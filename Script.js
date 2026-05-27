let strength = 0;
const WORLD_WIDTH = 2000;
const WORLD_HEIGHT = 1000;
const GYM_WIDTH = 1000;
const GYM_HEIGHT = 800;
const STORE_WIDTH = 1000;
const STORE_HEIGHT = 800;
let playerPos = { x: WORLD_WIDTH / 2 - 25, y: WORLD_HEIGHT / 2 - 25 }; // Start in the center of the world
const baseSpeed = 5;
let speedStat = baseSpeed;

let boxPos = { x: 450, y: 400 }; // Initial logical position for the box
const MINIMAP_WIDTH = 200;
const MINIMAP_HEIGHT = 100;

let currentLocation = 'world'; // Can be 'world', 'gym', 'store', or 'quest_building'
let questStarted = false;
let isUIVisible = false;
let hasGloves = false;
let questCompleted = false;
let mazeWalls = [];
let isAdminPanelVisible = false;
let credits = 0;
let hasMinimap = false;
let hasShownMinimapTooltip = false;
let questDialogState = 0; // 0: Not started, 1: Offered, needs minimap, 2: Quest active
let currentDialog = [];
let dialogIndex = 0;

// Define the total bounds of the playable area for the minimap
const TOTAL_WORLD_X_MIN = -500;
const TOTAL_WORLD_Y_MIN = -2200;
const TOTAL_WORLD_WIDTH = 5000; // from -500 to 4500
const TOTAL_WORLD_HEIGHT = 7800; // from -2200 to 5600 (Includes Area 2A)

// Track which keys are currently held down
const keys = { left: false, up: false, right: false, down: false };

// Movement Logic
$(document).keydown(function(e) {
    switch(e.which) {
        case 37: // Left Arrow
        case 65: // A
            keys.left = true; break;
        case 38: // Up Arrow
        case 87: // W
            keys.up = true; break;
        case 39: // Right Arrow
        case 68: // D
            keys.right = true; break;
        case 40: // Down Arrow
        case 83: // S
            keys.down = true; break;
        case 80: // 'P' key
            toggleAdminPanel();
            break;
    }
});

$(document).keyup(function(e) {
    switch(e.which) {
        case 37: case 65:
            keys.left = false; break;
        case 38: case 87:
            keys.up = false; break;
        case 39: case 68:
            keys.right = false; break;
        case 40: case 83:
            keys.down = false; break;
    }
});

let lastTime = performance.now();

function gameLoop(currentTime) {
    if (!currentTime) currentTime = performance.now();
    let dt = (currentTime - lastTime) / (1000 / 60); // Normalize to 60fps
    lastTime = currentTime;
    if (dt > 3) dt = 3; // Prevent huge jumps if tab is inactive

    let moved = false;
    let currentSpeed = speedStat * dt;

    if (!isUIVisible) { // Only allow movement if no UI is blocking
        if (keys.left || keys.up || keys.right || keys.down) {
            moved = true;
        }

        if (moved) {
            if (currentLocation === 'world') {
                let dx = (keys.left ? -currentSpeed : (keys.right ? currentSpeed : 0));
                let dy = (keys.up ? -currentSpeed : (keys.down ? currentSpeed : 0));

                // Try moving on X axis, then on Y axis, to allow sliding
                if (dx !== 0 && isValidWorldPosition(playerPos.x + dx, playerPos.y)) {
                    playerPos.x += dx;
                }
                if (dy !== 0 && isValidWorldPosition(playerPos.x, playerPos.y + dy)) {
                    playerPos.y += dy;
                }

                updateCamera();
                updateMinimap();

                // --- Quest Visibility Logic ---
                if (questDialogState >= 1) { // Only run this if the quest has been offered
                    const size = 50; // Player size
                    const inHallway = (playerPos.x >= 900 && playerPos.x <= 1100 - size && playerPos.y >= -200 && playerPos.y <= 0);
                    const inRoom = (playerPos.x >= -500 && playerPos.x <= 2500 - size && playerPos.y >= -2200 && playerPos.y <= -200);

                    if (hasMinimap) { // Only show/allow access if minimap is bought
                        // Show/hide the quest room and maze based on player location
                        if (inHallway || inRoom) {
                            // Show a one-time tooltip about the minimap
                            if (!hasShownMinimapTooltip) {
                                hasShownMinimapTooltip = true;
                                $('#minimap-tooltip').fadeIn(400).delay(5000).fadeOut(400);
                            }

                            if (!questStarted) questStarted = true; // Officially start the quest
                            $('#quest-room, .maze-wall, .credit:not(.collected)').show();
                            if (!hasGloves) $('#quest-gloves').show();
                        } else {
                            $('#quest-room, .maze-wall, #quest-gloves, .credit').hide();
                        }

                        // Show/hide the fog of war effect
                        if (inHallway || inRoom) {
                            $('#fog-of-war').show();
                        } else {
                            $('#fog-of-war').hide();
                        }
                    }
                }
            } else if (currentLocation === 'gym') {
                let origPlayerX = playerPos.x;
                let origPlayerY = playerPos.y;

                // --- Handle X-axis movement ---
                let dx = (keys.left ? -currentSpeed : (keys.right ? currentSpeed : 0));
                if (dx !== 0) {
                    if (isRectColliding({x: origPlayerX + dx, y: origPlayerY, w: 50, h: 50}, {x: boxPos.x, y: boxPos.y, w: 100, h: 100})) {
                        let nextBoxX = boxPos.x + dx;
                        if (nextBoxX >= 0 && nextBoxX <= GYM_WIDTH - 100) { boxPos.x = nextBoxX; playerPos.x += dx; }
                    } else { playerPos.x += dx; }
                }

                // --- Handle Y-axis movement ---
                let dy = (keys.up ? -currentSpeed : (keys.down ? currentSpeed : 0));
                if (dy !== 0) {
                    if (isRectColliding({x: playerPos.x, y: origPlayerY + dy, w: 50, h: 50}, {x: boxPos.x, y: boxPos.y, w: 100, h: 100})) {
                        let nextBoxY = boxPos.y + dy;
                        if (nextBoxY >= 0 && nextBoxY <= GYM_HEIGHT - 100) { boxPos.y = nextBoxY; playerPos.y += dy; }
                    } else { playerPos.y += dy; }
                }

                updateGymCamera();
                $('#push-box').css({left: boxPos.x + 'px', top: boxPos.y + 'px'});
            } else if (currentLocation === 'store') {
                let dx = (keys.left ? -currentSpeed : (keys.right ? currentSpeed : 0));
                let dy = (keys.up ? -currentSpeed : (keys.down ? currentSpeed : 0));
                playerPos.x += dx;
                playerPos.y += dy;
                // Add boundary checks for the store
                const size = 50;
                playerPos.x = Math.max(0, Math.min(playerPos.x, STORE_WIDTH - size));
                playerPos.y = Math.max(0, Math.min(playerPos.y, STORE_HEIGHT - size));
                updateStoreCamera();
            } else if (currentLocation === 'quest_building') {
                let dx = (keys.left ? -currentSpeed : (keys.right ? currentSpeed : 0));
                let dy = (keys.up ? -currentSpeed : (keys.down ? currentSpeed : 0));
                playerPos.x += dx;
                playerPos.y += dy;
                // Add boundary checks for the quest building
                const size = 50;
                playerPos.x = Math.max(0, Math.min(playerPos.x, 1000 - size));
                playerPos.y = Math.max(0, Math.min(playerPos.y, 800 - size));
                updateQuestBuildingCamera();
            }
            if (moved) {
                checkCollision();
                updateCoordinatesDisplay();
            }
        }
    }
    requestAnimationFrame(gameLoop);
}

function isValidWorldPosition(x, y) {
    const size = 50; // Player size
    // Main box bounds
    const inMain = (x >= 0 && x <= WORLD_WIDTH - size && y >= 0 && y <= WORLD_HEIGHT - size);

    // Hallway bounds: x between 900 and 1100, y between -200 and 0
    const inHallway = (x >= 900 && x <= 1100 - size && y >= -200 && y <= 0);
    // Quest Room bounds: x between -500 and 2500, y between -2200 and -200
    const inRoom = (x >= -500 && x <= 2500 - size && y >= -2200 && y <= -200);
    
    // Area 2 bounds
    const inArea2HallwayRight = (x >= 1950 && x <= 3050 - size && y >= 400 && y <= 600 - size);
    const inArea2HallwayDown = (x >= 2300 && x <= 2500 - size && y >= 600 - size && y <= 1600 - size);
    const inArea2Main = (x >= 1500 && x <= 3000 - size && y >= 1600 - size && y <= 3100 - size);
    const inArea2AHallwayDown = (x >= 2300 && x <= 2500 - size && y >= 3100 - size && y <= 4100 - size);
    const inArea2AMain = (x >= 1500 && x <= 3000 - size && y >= 4100 - size && y <= 5600 - size);
    
    const inArea3Main = (x >= 3000 && x <= 4500 - size && y >= -250 && y <= 1250 - size);

    // Check if player is in a valid zone
    const inWalkableArea = inMain || ( (questDialogState >= 1 && hasMinimap) && (inHallway || inRoom) ) || inArea2HallwayRight || inArea2HallwayDown || inArea2Main || inArea2AHallwayDown || inArea2AMain || inArea3Main;
    if (!inWalkableArea) return false;

    // Check for collision with maze walls if the quest has started
    if (inHallway || inRoom) {
        for (const wall of mazeWalls) {
            if (isRectColliding({x: x, y: y, w: size, h: size}, wall)) {
                return false; // Colliding with a maze wall
            }
        }
    }
    return true;
}

function isRectColliding(r1, r2) {
    return !(
        r1.x + r1.w < r2.x ||
        r1.y + r1.h < r2.y ||
        r1.x > r2.x + r2.w ||
        r1.y > r2.y + r2.h
    );
}

function updateCamera() {
    const screenCenterX = window.innerWidth / 2;
    const screenCenterY = window.innerHeight / 2;

    // Move the world opposite to the player's logical position
    $("#Gamebox").css({
        "transform": `translate(${-playerPos.x - 25 + screenCenterX}px, ${-playerPos.y - 25 + screenCenterY}px)`
    });
}

function updateGymCamera() {
    const screenCenterX = window.innerWidth / 2;
    const screenCenterY = window.innerHeight / 2;

    // Move the gym contents opposite to the player's logical position
    $("#gym-contents").css({
        "transform": `translate(${-playerPos.x - 25 + screenCenterX}px, ${-playerPos.y - 25 + screenCenterY}px)`
    });
}

function updateStoreCamera() {
    const screenCenterX = window.innerWidth / 2;
    const screenCenterY = window.innerHeight / 2;

    // Move the store contents opposite to the player's logical position
    $("#store-contents").css({
        "transform": `translate(${-playerPos.x - 25 + screenCenterX}px, ${-playerPos.y - 25 + screenCenterY}px)`
    });
}

function updateQuestBuildingCamera() {
    const screenCenterX = window.innerWidth / 2;
    const screenCenterY = window.innerHeight / 2;

    // Move the quest building contents opposite to the player's logical position
    $("#quest-building-contents").css({
        "transform": `translate(${-playerPos.x - 25 + screenCenterX}px, ${-playerPos.y - 25 + screenCenterY}px)`
    });
}

function checkCollision() {
    if (currentLocation === 'world') {
        const p = document.getElementById('player').getBoundingClientRect(); // Player is fixed in viewport center
        const gymDoor = document.getElementById('gym-door').getBoundingClientRect();

        if (p.left < gymDoor.right && p.right > gymDoor.left && p.top < gymDoor.bottom && p.bottom > gymDoor.top) {
            enterGym();
            return; // Exit after entering to prevent other checks
        }

        const storeDoor = document.getElementById('store-door').getBoundingClientRect();
        if (p.left < storeDoor.right && p.right > storeDoor.left && p.top < storeDoor.bottom && p.bottom > storeDoor.top) {
            enterStore();
            return;
        }

        const questDoor = document.getElementById('quest-building-door').getBoundingClientRect();
        if (p.left < questDoor.right && p.right > questDoor.left && p.top < questDoor.bottom && p.bottom > questDoor.top) {
            // If player has the gloves, touching the door completes the quest
            if (questStarted && hasGloves && !questCompleted) {
                completeQuest();
                return;
            } 
            // Otherwise, if they have enough strength, they enter the building
            else if (strength >= 50) {
                enterQuestBuilding();
                return;
            }
        }

        // --- Quest Logic ---
        if (questStarted) {
            // Check for credit collision
            $('.credit:visible').each(function() {
                const credit = this.getBoundingClientRect();
                if (p.left < credit.right && p.right > credit.left && p.top < credit.bottom && p.bottom > credit.top) {
                    credits++;
                    updateCreditDisplay();
                    $(this).hide().addClass('collected');
                    $('#minimap-' + $(this).attr('id')).hide();
                }
            });

            if (!hasGloves) { // State: Quest active, need to find gloves
                const gloves = document.getElementById('quest-gloves').getBoundingClientRect();
                if (gloves.width > 0 && p.left < gloves.right && p.right > gloves.left && p.top < gloves.bottom && p.bottom > gloves.top) {
                    hasGloves = true;
                    $('#quest-gloves, #minimap-gloves').hide();
                    $('#quest-building-door').text('Return the Gloves!');
                }
            }
        }
    } else if (currentLocation === 'gym') {
        const p = document.getElementById('player').getBoundingClientRect();
        const exitDoor = document.getElementById('gym-exit-door').getBoundingClientRect();
        const treadmill = document.getElementById('treadmill').getBoundingClientRect();

        if (p.left < exitDoor.right && p.right > exitDoor.left && p.top < exitDoor.bottom && p.bottom > exitDoor.top) {
            goBack();
        }

        if (p.left < treadmill.right && p.right > treadmill.left && p.top < treadmill.bottom && p.bottom > treadmill.top) {
            if (speedStat < 7) {
                speedStat += 0.01;
                if (speedStat > 7) speedStat = 7; // Cap precisely at 7
                updateSpeedDisplay();
            }
        }
    } else if (currentLocation === 'store') {
        const p = document.getElementById('player').getBoundingClientRect();
        const exitDoor = document.getElementById('store-exit-door').getBoundingClientRect();

        if (p.left < exitDoor.right && p.right > exitDoor.left && p.top < exitDoor.bottom && p.bottom > exitDoor.top) {
            goBack();
        }
    } else if (currentLocation === 'quest_building') {
        const p = document.getElementById('player').getBoundingClientRect();
        const exitDoor = document.getElementById('quest-building-exit-door').getBoundingClientRect();

        if (p.left < exitDoor.right && p.right > exitDoor.left && p.top < exitDoor.bottom && p.bottom > exitDoor.top) {
            goBack();
        }
    }
}

function enterGym() {
    currentLocation = 'gym';
    playerPos = { x: GYM_WIDTH / 2 - 25, y: GYM_HEIGHT - 200 }; // Start near the exit door, but not on top of it
    boxPos = { x: 450, y: 400 }; // Reset box position
    $('#push-box').css({left: boxPos.x + 'px', top: boxPos.y + 'px'});

    updateSpeedDisplay();

    $("#Gamebox, #minimap").hide();
    $("#gym").show();
    updateStrengthDisplay(); // Initialize strength display
    isUIVisible = false; // Ensure movement is enabled in the gym
    updateGymCamera();
    updateCoordinatesDisplay();
}

function enterStore() {
    currentLocation = 'store';
    playerPos = { x: STORE_WIDTH / 2 - 25, y: STORE_HEIGHT - 200 };

    $("#Gamebox, #minimap").hide();
    $("#store").show();
    isUIVisible = false;
    updateStoreCamera();
    updateCoordinatesDisplay();
}

function enterQuestBuilding() {
    currentLocation = 'quest_building';
    playerPos = { x: 1000 / 2 - 25, y: 800 - 200 };

    $("#Gamebox, #minimap").hide();
    $("#quest-building").show();
    isUIVisible = false;
    updateQuestBuildingCamera();
    updateCoordinatesDisplay();
}

function goBack() {
    currentLocation = 'world';
    playerPos = { x: 400, y: 350 }; // Emerge safely below the gym door

    $("#gym, #store, #quest-building").hide();
    $("#Gamebox").show();
    if (hasMinimap) {
        $("#minimap").show();
    }
    updateCamera();
    updateCoordinatesDisplay();
}

function buyMinimap() {
    if (!hasMinimap && credits >= 50) {
        credits -= 50;
        hasMinimap = true;
        updateCreditDisplay();
        $('#buy-minimap-btn').text('Purchased!').css({'cursor': 'default', 'opacity': '0.6'});
        // If quest has been offered, reveal the quest area on the minimap now
        if (questDialogState >= 1) {
            $('#minimap-hallway, #minimap-quest-room, #minimap-gloves, .minimap-maze-wall, .minimap-credit').show();
        }
    }
}

const initialDialog1 = [
    "So, you wanna become a space traveler eh?",
    "I might be able to help you out, but first I need a favor.",
    "I dropped my gloves out in the unpowered area behind this building. I'll give you authorization to go there and find my gloves.",
    "Here, take these credits and go next door to buy a minimap radar. It's dark back there and you won't be able to see much."
];

const reminderDialog = [
    "Take the credits I gave you and go buy a minimap so you can see in the unpowered area."
];

const completedDialog1 = [
    "Ah, you found my gloves! Thanks, that's a big help.",
    "I'm setting up your next mission now."
];

const initialDialog2 = [
    "Alright, for your next task, I need you to venture further out.",
    "But let's wait until the next area is ready."
];

const reminderDialog2 = [
    "Just hang tight, the next area isn't ready yet."
];

function talkToNpc() {
    if (questDialogState === 0) {
        showDialog(initialDialog1);
    } else if (questDialogState === 1) {
        if (questCompleted) {
            showDialog(completedDialog1);
        } else if (!hasMinimap) {
            showDialog(reminderDialog);
        }
    } else if (questDialogState === 2) {
        showDialog(initialDialog2);
    } else if (questDialogState >= 3) {
        showDialog(reminderDialog2);
    }
}

function showDialog(lines) {
    isUIVisible = true;
    currentDialog = lines;
    dialogIndex = 0;
    $('#dialog-text').text(currentDialog[dialogIndex]);
    $('#dialog-box').show();
}

function progressDialog() {
    dialogIndex++;
    if (dialogIndex < currentDialog.length) {
        $('#dialog-text').text(currentDialog[dialogIndex]);
    } else {
        $('#dialog-box').hide();
        isUIVisible = false;
        if (questDialogState === 0 && currentDialog === initialDialog1) {
            questDialogState = 1;
            credits += 50;
            updateCreditDisplay();
            $('#quest-hallway').show();
            // If player already bought the minimap, show the quest area on it now.
            if (hasMinimap) {
                $('#minimap-hallway, #minimap-quest-room, #minimap-gloves, .minimap-maze-wall, .minimap-credit').show();
            }
            $('#quest-building-door').text('Find the Lost Item');
        } else if (questDialogState === 1 && currentDialog === completedDialog1) {
            questDialogState = 2;
        } else if (questDialogState === 2 && currentDialog === initialDialog2) {
            questDialogState = 3;
        }
    }
}

function toggleAdminPanel() {
    isAdminPanelVisible = !isAdminPanelVisible;
    if (isAdminPanelVisible) {
        $('#admin-strength').val(strength);
        $('#admin-speed').val(speedStat.toFixed(2));
        $('#admin-panel').show();
        isUIVisible = true;
    } else {
        $('#admin-panel').hide();
        isUIVisible = false;
    }
}

function applyAdminChanges() {
    const newStrength = parseInt($('#admin-strength').val(), 10);
    const newSpeed = parseFloat($('#admin-speed').val());

    if (!isNaN(newStrength) && newStrength >= 0) {
        strength = newStrength;
        updateStrengthDisplay();
        if (strength >= 50) {
            $("#quest-building-door").css("opacity", "1");
        } else {
            $("#quest-building-door").css("opacity", "0.5");
        }
    }

    if (!isNaN(newSpeed) && newSpeed > 0) {
        speedStat = newSpeed;
        updateSpeedDisplay();
    }

    toggleAdminPanel(); // Hide panel after applying
}

function adminCompleteQuest() {
    hasGloves = true;
    $('#quest-gloves, #minimap-gloves').hide();
    if (questStarted) {
        $('#quest-building-door').text('Return the Gloves!');
    }
    toggleAdminPanel();
}

function updateCreditDisplay() {
    $("#credit-display").text("Credits: " + credits);
}

function updateStrengthDisplay() {
    $("#strengthdisplay").text("Current Strength: " + strength);
}

function updateSpeedDisplay() {
    $("#speed-display").text("Speed: " + speedStat.toFixed(2));
}

function updateCoordinatesDisplay() {
    $("#coordinates-display").text("X: " + Math.round(playerPos.x) + " Y: " + Math.round(playerPos.y));
}

// Keep your existing trainstrength logic
function trainstrength() {
    if (strength < 100) {
        strength++;
        updateStrengthDisplay();
        if (strength >= 50) $("#quest-building-door").css("opacity", "1");
    }
}

function completeQuest() {
    questCompleted = true;
    $('#quest-building-door').css('opacity', '1').css('cursor', 'default').text('Quest Complete!');
    // Future: give XP, unlock something else, etc.
}

function initializeMazeWalls() {
    $('.maze-wall').each(function() {
        const wall = $(this);
        mazeWalls.push({
            x: parseInt(wall.css('left')),
            y: parseInt(wall.css('top')),
            w: wall.width(),
            h: wall.height()
        });
    });
}

function setupMinimap() {
    const worldBorder = $('#minimap-world-border');
    const gym = $('#gym-door');
    const store = $('#store-door');
    const quest = $('#quest-building-door');
    const hallway = $('#quest-hallway');
    const questRoom = $('#quest-room');
    const lockedPath = $('#locked-path');
    const gloves = $('#quest-gloves');
    const area2HallwayRight = $('#area2-hallway-right');
    const area2HallwayDown = $('#area2-hallway-down');
    const area2Main = $('#area2-main');
    const area2AHallwayDown = $('#area2a-hallway-down');
    const area2AMain = $('#area2a-main');
    const area3Main = $('#area3-main');

    const scaleX = MINIMAP_WIDTH / TOTAL_WORLD_WIDTH;
    const scaleY = scaleX; // Use uniform scaling to prevent distortion

    worldBorder.css({
        left: ((0 - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((0 - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (WORLD_WIDTH * scaleX) + 'px',
        height: (WORLD_HEIGHT * scaleY) + 'px'
    });

    $('#minimap-gym').css({
        left: ((gym.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((gym.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px'
    });

    $('#minimap-store').css({
        left: ((store.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((store.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px'
    });

    $('#minimap-quest-building').css({
        left: ((quest.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((quest.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px'
    });

    $('#minimap-hallway').css({
        left: ((hallway.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((hallway.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (hallway.width() * scaleX) + 'px',
        height: (hallway.height() * scaleY) + 'px'
    });

    $('#minimap-quest-room').css({
        left: ((questRoom.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((questRoom.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (questRoom.width() * scaleX) + 'px',
        height: (questRoom.height() * scaleY) + 'px'
    });

    $('#minimap-locked-path').css({
        left: ((lockedPath.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((lockedPath.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (lockedPath.width() * scaleX) + 'px',
        height: (lockedPath.height() * scaleY) + 'px'
    });

    $('#minimap-gloves').css({
        left: ((gloves.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((gloves.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px'
    });
    
    $('#minimap-area2-hallway-right').css({
        left: ((area2HallwayRight.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area2HallwayRight.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area2HallwayRight.width() * scaleX) + 'px',
        height: (area2HallwayRight.height() * scaleY) + 'px'
    });

    $('#minimap-area2-hallway-down').css({
        left: ((area2HallwayDown.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area2HallwayDown.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area2HallwayDown.width() * scaleX) + 'px',
        height: (area2HallwayDown.height() * scaleY) + 'px'
    });

    $('#minimap-area2-main').css({
        left: ((area2Main.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area2Main.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area2Main.width() * scaleX) + 'px',
        height: (area2Main.height() * scaleY) + 'px'
    });

    $('#minimap-area2a-hallway-down').css({
        left: ((area2AHallwayDown.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area2AHallwayDown.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area2AHallwayDown.width() * scaleX) + 'px',
        height: (area2AHallwayDown.height() * scaleY) + 'px'
    });

    $('#minimap-area2a-main').css({
        left: ((area2AMain.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area2AMain.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area2AMain.width() * scaleX) + 'px',
        height: (area2AMain.height() * scaleY) + 'px'
    });

    $('#minimap-area3-main').css({
        left: ((area3Main.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
        top: ((area3Main.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
        width: (area3Main.width() * scaleX) + 'px',
        height: (area3Main.height() * scaleY) + 'px'
    });

    $('.maze-wall').each(function(index) {
        const wall = $(this);
        $('#minimap-maze-wall-' + (index + 1)).css({
            left: ((wall.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
            top: ((wall.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px',
            width: (wall.width() * scaleX) + 'px',
            height: (wall.height() * scaleY) + 'px'
        });
    });

    // Add credits to minimap
    $('.credit').each(function(index) {
        const credit = $(this);
        $('#minimap-credit-' + (index + 1)).css({
            left: ((credit.position().left - TOTAL_WORLD_X_MIN) * scaleX) + 'px',
            top: ((credit.position().top - TOTAL_WORLD_Y_MIN) * scaleY) + 'px'
        });
    });
}

function updateMinimap() {
    const scaleX = MINIMAP_WIDTH / TOTAL_WORLD_WIDTH;
    const scaleY = scaleX; // Use uniform scaling to prevent distortion

    const mapCenterX = MINIMAP_WIDTH / 2;
    const mapCenterY = MINIMAP_HEIGHT / 2;

    const playerScaledX = (playerPos.x - TOTAL_WORLD_X_MIN) * scaleX;
    const playerScaledY = (playerPos.y - TOTAL_WORLD_Y_MIN) * scaleY;

    $('#minimap-world-view').css({
        "transform": `translate(${-playerScaledX + mapCenterX}px, ${-playerScaledY + mapCenterY}px)`
    });
}

$(document).ready(function() {
    // Setup event listeners for admin panel
    $("#minimap").hide(); // Minimap is purchased from the store
    $('#admin-apply-btn').on('click', applyAdminChanges);
    $('#admin-complete-quest-btn').on('click', adminCompleteQuest);
    $('#admin-close-btn').on('click', toggleAdminPanel);
    $('#dialog-next').on('click', progressDialog);

    // Temporarily show hidden elements to calculate their dimensions and positions correctly
    $('#quest-hallway, #quest-room, #quest-gloves, .maze-wall, .credit').show();

    // Initialize game state and start the loop
    initializeMazeWalls();
    setupMinimap();
    updateCamera();
    updateMinimap();

    // Hide them again
    $('#quest-hallway, #quest-room, #quest-gloves, .maze-wall, .credit').hide();

    $("#minimap").hide(); // Hide minimap AFTER its contents have been positioned
    updateCreditDisplay();
    updateCoordinatesDisplay();
    requestAnimationFrame(gameLoop);
});