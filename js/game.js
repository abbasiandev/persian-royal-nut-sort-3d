// High-End Game Controller for Persian Nut Sort Game
// Features: Multi-Nut Batching, Cascading Flight, A* Hint System, Deadlock Detection, Shop & Daily Challenge

window.toPersianDigits = function (num) {
    if (num === null || num === undefined) return '';
    const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return String(num).replace(/[0-9]/g, d => faDigits[parseInt(d, 10)]);
};

class GameController {
    constructor() {
        this.canvasContainer = document.getElementById('game-container');
        this.scene = new GameScene(this.canvasContainer);

        this.currentLevelIndex = 1;
        this.levelData = null;
        this.bolts = [];
        this.boltSpacing = 1.35;
        this.selectedBoltIndex = null;
        this.selectedNuts = []; // Array of { mesh, colorKey, originalY }
        this.isAnimating = false;
        this.activeAnimations = [];
        this.undoStack = [];
        this.extraBoltsAdded = 0;
        this.movesCount = 0;
        this.activeHint = null;
        this.toastTimeout = null;

        // Player profile state
        this.playerName = localStorage.getItem('persian_royal_player_name') || '';
        this.profile = {
            name: this.playerName || 'استاد پارسی',
            coins: 500,
            xp: 150,
            level: 1,
            title: 'شاگرد زرگر (Goldsmith Apprentice)',
            stars: 12,
            lastLevelPlayed: 1,
            highestLevel: 1
        };

        // Authentic Persian names pool for random suggestion
        this.persianNames = [
            'کوروش زرگر', 'نگین شاهی', 'سهراب دلاور', 'پریسا اصفهانی',
            'بهرام گور', 'شیدا پارسی', 'آرش کمانگیر', 'روژان سلطنتی',
            'سپهر کیانی', 'آناهیتا میناکار', 'فرزاد صفوی', 'درسا زرین',
            'مهرشاد قاجار', 'افسانه فیروزه', 'کیوان خسروی'
        ];

        this.initUI();
        this.initSession();
    }

    async initSession() {
        await this.loadProfile();

        // 1. Determine saved level from localStorage or server profile (remember progress!)
        const savedLevelStr = localStorage.getItem('persian_nut_last_level');
        let targetLevel = 1;
        if (savedLevelStr) {
            targetLevel = parseInt(savedLevelStr, 10);
        } else if (this.profile && (this.profile.lastLevelPlayed || this.profile.highestLevel)) {
            targetLevel = this.profile.lastLevelPlayed || this.profile.highestLevel || 1;
        }

        // Default start at level 4 if user had no previous progress (for immediate rich experience)
        if (!savedLevelStr && targetLevel === 1) {
            targetLevel = 4;
        }

        this.currentLevelIndex = targetLevel;

        // 2. Check if user already registered their name in browser
        const savedName = localStorage.getItem('persian_royal_player_name');
        if (savedName && savedName.trim().length >= 2) {
            this.playerName = savedName.trim();
            this.profile.name = this.playerName;
            this.updateProfileUI();
            this.loadLevel(this.currentLevelIndex);

            // Warm Persian welcome-back toast!
            setTimeout(() => {
                this.showToast(`👑 خوش برگشتید، ${this.playerName}! پیشرفت شما از مرحله ${window.toPersianDigits(this.currentLevelIndex)} بارگذاری شد.`);
            }, 600);
        } else {
            // First time visitor: load level in 3D background and present royal onboarding modal
            this.loadLevel(this.currentLevelIndex);
            setTimeout(() => {
                this.openWelcomeModal(false, this.currentLevelIndex);
            }, 300);
        }
    }

    async loadProfile() {
        if (window.api) {
            const apiProfile = await window.api.getProfile();
            this.profile = { ...this.profile, ...apiProfile };
            if (this.playerName) this.profile.name = this.playerName;
            this.updateProfileUI();
        }
    }

    updateProfileUI() {
        const currentName = this.playerName || this.profile.name || 'استاد پارسی';

        const nameEls = document.querySelectorAll('#player-display-name, .player-name-val');
        nameEls.forEach(el => el.textContent = currentName);

        const coinEls = document.querySelectorAll('.player-coins');
        coinEls.forEach(el => el.textContent = window.toPersianDigits(this.profile.coins || 0));

        const titleEls = document.querySelectorAll('.player-title');
        titleEls.forEach(el => el.textContent = this.profile.title || '');

        const xpEls = document.querySelectorAll('.player-level');
        xpEls.forEach(el => el.textContent = `سطح ${window.toPersianDigits(this.profile.level || 1)}`);
    }

    openWelcomeModal(isEditMode = false, resumeLevel = 1) {
        const modal = document.getElementById('welcome-modal');
        const titleEl = document.getElementById('welcome-modal-title');
        const descEl = document.getElementById('welcome-modal-desc');
        const inputEl = document.getElementById('player-name-input');
        const resumeBox = document.getElementById('welcome-resume-box');
        const resumeText = document.getElementById('welcome-resume-text');
        const closeBtn = document.getElementById('welcome-close');
        const saveLabel = document.getElementById('btn-save-name-label');

        if (!modal) return;

        if (isEditMode) {
            if (titleEl) titleEl.textContent = 'ویرایش نام و شناسنامه استاد شاهی';
            if (descEl) descEl.textContent = 'می‌توانید نام یا لقب خود را در هر زمان تغییر دهید تا در کارگاه، خزانه و تالار بزرگان ثبت گردد:';
            if (inputEl) inputEl.value = this.playerName || '';
            if (resumeBox) resumeBox.classList.add('hidden');
            if (closeBtn) closeBtn.classList.remove('hidden');
            if (saveLabel) saveLabel.textContent = '✨ ثبت و ذخیره نام جدید';
        } else {
            if (titleEl) titleEl.textContent = 'به بازی مهره‌چین سلطنتی پارسی خوش آمدید';
            if (descEl) descEl.textContent = 'لطفاً نام یا لقب شاهی خود را وارد نمایید تا تمام دستاوردها، سکه‌ها و پیشرفت مراحل شما در این مرورگر جاودانه ثبت شود:';
            if (inputEl) inputEl.value = '';
            if (resumeLevel && resumeLevel > 1 && resumeBox && resumeText) {
                resumeText.innerHTML = `ادامه از آخرین مرحله ذخیره‌شده: <strong>مرحله ${window.toPersianDigits(resumeLevel)}</strong>`;
                resumeBox.classList.remove('hidden');
            } else if (resumeBox) {
                resumeBox.classList.add('hidden');
            }
            if (closeBtn) closeBtn.classList.add('hidden');
            if (saveLabel) saveLabel.textContent = '👑 ورود به تالار شاهی و ثبت نام';
        }

        modal.classList.remove('hidden');
        setTimeout(() => inputEl?.focus(), 250);
    }

    savePlayerName() {
        const inputEl = document.getElementById('player-name-input');
        const raw = (inputEl ? inputEl.value : '').trim();
        const finalName = raw.length >= 2 ? raw : (this.playerName || 'استاد پارسی');

        this.playerName = finalName;
        this.profile.name = finalName;

        localStorage.setItem('persian_royal_player_name', finalName);
        if (window.api) {
            window.api.saveProfile({
                name: finalName,
                lastLevelPlayed: this.currentLevelIndex,
                highestLevel: Math.max(this.profile.highestLevel || 1, this.currentLevelIndex)
            });
        }

        this.updateProfileUI();
        this.toggleModal('welcome-modal', false);

        if (window.sounds && window.sounds.playBoltComplete) {
            window.sounds.playBoltComplete();
        }

        this.showToast(`👑 نام شاهی «${finalName}» ثبت شد. پیروز باشید!`);
    }

    suggestRandomName() {
        const idx = Math.floor(Math.random() * this.persianNames.length);
        const name = this.persianNames[idx];
        const input = document.getElementById('player-name-input');
        if (input) {
            input.value = name;
            input.focus();
        }
        if (window.sounds && window.sounds.playSelect) {
            window.sounds.playSelect();
        }
    }

    showToast(message, duration = 3800) {
        const toast = document.getElementById('royal-toast');
        const msgEl = document.getElementById('toast-message');
        if (!toast || !msgEl) return;

        msgEl.textContent = message;
        toast.classList.remove('hidden');

        if (this.toastTimeout) clearTimeout(this.toastTimeout);
        this.toastTimeout = setTimeout(() => {
            toast.classList.add('hidden');
        }, duration);
    }

    initUI() {
        // Controls
        document.getElementById('btn-undo')?.addEventListener('click', () => this.undoMove());
        document.getElementById('btn-restart')?.addEventListener('click', () => this.restartLevel());
        document.getElementById('btn-add-bolt')?.addEventListener('click', () => this.addExtraBolt());
        document.getElementById('btn-hint')?.addEventListener('click', () => this.requestHint());
        document.getElementById('btn-sound')?.addEventListener('click', () => this.toggleSound());
        document.getElementById('btn-shop')?.addEventListener('click', () => this.openShop());
        document.getElementById('shop-close')?.addEventListener('click', () => this.toggleModal('shop-modal', false));
        document.getElementById('btn-daily')?.addEventListener('click', () => this.loadDailyChallenge());
        document.getElementById('btn-next-level')?.addEventListener('click', () => this.nextLevel());
        document.getElementById('btn-win-restart')?.addEventListener('click', () => this.restartLevel());

        // Player Profile & Name modal interactions
        document.getElementById('player-profile-pill')?.addEventListener('click', () => {
            this.openWelcomeModal(true, this.currentLevelIndex);
        });
        document.getElementById('btn-save-name')?.addEventListener('click', () => {
            this.savePlayerName();
        });
        document.getElementById('btn-suggest-name')?.addEventListener('click', () => {
            this.suggestRandomName();
        });
        document.getElementById('welcome-close')?.addEventListener('click', () => {
            this.toggleModal('welcome-modal', false);
        });
        document.getElementById('player-name-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.savePlayerName();
            }
        });

        // Level crest: Click to open Infinite Stage Selector modal!
        document.getElementById('level-badge')?.addEventListener('click', () => {
            this.toggleModal('level-jumper-modal', true);
        });
        document.getElementById('jumper-close')?.addEventListener('click', () => {
            this.toggleModal('level-jumper-modal', false);
        });
        document.getElementById('btn-custom-jump')?.addEventListener('click', () => {
            const input = document.getElementById('custom-level-input');
            const targetLvl = parseInt(input?.value, 10);
            if (!isNaN(targetLvl) && targetLvl >= 1) {
                this.loadLevel(targetLvl);
                this.toggleModal('level-jumper-modal', false);
            }
        });

        // Deadlock action buttons
        document.getElementById('deadlock-undo')?.addEventListener('click', () => {
            this.toggleDeadlockBanner(false);
            this.undoMove();
        });
        document.getElementById('deadlock-bolt')?.addEventListener('click', () => {
            this.toggleDeadlockBanner(false);
            this.addExtraBolt();
        });
    }

    loadLevel(levelIndex, customLevelData = null) {
        this.currentLevelIndex = levelIndex;
        this.levelData = customLevelData || (window.getLevel ? window.getLevel(levelIndex) : PRESET_LEVELS[levelIndex]) || PRESET_LEVELS[0];

        // Persist level progress across browser sessions!
        localStorage.setItem('persian_nut_last_level', levelIndex);
        if (this.profile) {
            this.profile.lastLevelPlayed = levelIndex;
            if (levelIndex > (this.profile.highestLevel || 1)) {
                this.profile.highestLevel = levelIndex;
            }
            if (window.api) {
                window.api.saveProfile({
                    lastLevelPlayed: levelIndex,
                    highestLevel: this.profile.highestLevel
                });
            }
        }

        // Dynamically analyze bolts content & gem color palette
        const colorCounts = {};
        if (this.levelData && this.levelData.bolts) {
            this.levelData.bolts.forEach(bolt => {
                bolt.forEach(colorKey => {
                    colorCounts[colorKey] = (colorCounts[colorKey] || 0) + 1;
                });
            });
        }

        let dominantColor = 'TURQUOISE';
        let maxCount = -1;
        for (const [col, count] of Object.entries(colorCounts)) {
            if (count > maxCount) {
                maxCount = count;
                dominantColor = col;
            }
        }
        if (!dominantColor || maxCount <= 0) dominantColor = 'TURQUOISE';

        // Update 100% full-screen dynamic atmosphere, ceiling rosettes & lighting!
        if (this.scene && this.scene.updateThemeBackground) {
            this.scene.updateThemeBackground(dominantColor, this.levelData.id || levelIndex);
        }

        this.undoStack = [];
        this.extraBoltsAdded = 0;
        this.movesCount = 0;
        this.selectedBoltIndex = null;
        this.selectedNuts = [];
        this.isAnimating = false;
        this.activeAnimations = [];
        this.activeHint = null;

        this.updateMovesDisplay();
        this.toggleDeadlockBanner(false);

        // Clear existing 3D scene elements
        this.bolts.forEach(bolt => {
            this.scene.scene.remove(bolt.group);
            bolt.stack.forEach(item => {
                this.scene.scene.remove(item.mesh);
            });
        });
        this.bolts = [];
        this.scene.fx.clearAllSpirals();

        // Hide win modal
        this.toggleModal('win-modal', false);

        // Update Level Badge UI with Persian digits
        const badge = document.getElementById('level-title');
        if (badge) {
            badge.textContent = this.levelData.titleFa || `مرحله ${window.toPersianDigits(this.levelData.id || 1)}`;
        }

        // Build bolts and nuts
        const boltCount = this.levelData.bolts.length;
        const startX = -((boltCount - 1) * this.boltSpacing) / 2;

        this.levelData.bolts.forEach((colorList, bIdx) => {
            const posX = startX + bIdx * this.boltSpacing;
            const boltGroup = this.scene.boltFactory.createBolt(bIdx, STACK_MAX);
            boltGroup.position.set(posX, 0, 0);
            this.scene.scene.add(boltGroup);

            const stack = [];
            colorList.forEach((colorKey, sIdx) => {
                // Mystery nut if defined in mysteryMap or bottom layer in higher levels
                const isMystery = Boolean(this.levelData.mysteryMap && this.levelData.mysteryMap[`${bIdx}:${sIdx}`]);
                const nutMesh = this.scene.nutFactory.createNut(colorKey, isMystery);
                const nutY = this.scene.boltFactory.getNutY(sIdx);
                nutMesh.position.set(posX, nutY, 0);
                nutMesh.userData.boltIndex = bIdx;
                nutMesh.userData.currentBolt = bIdx;
                nutMesh.userData.stackIndex = sIdx;
                nutMesh.children.forEach(child => {
                    child.userData.boltIndex = bIdx;
                    child.userData.currentBolt = bIdx;
                });
                this.scene.scene.add(nutMesh);

                stack.push({
                    colorKey: colorKey,
                    mesh: nutMesh
                });
            });

            const boltObj = {
                boltIndex: bIdx,
                group: boltGroup,
                posX: posX,
                stack: stack,
                isCompleted: false
            };
            this.bolts.push(boltObj);

            // Reveal top nut if mystery
            this.checkRevealTopMystery(boltObj);

            // Check if already completed on load (creates golden spiral ribbon like in shot_01.webp)
            this.checkBoltCompletion(boltObj, false, true);
        });

        // Frame all bolts with safe ergonomic borders on mobile/desktop
        this.scene.updateCameraFraming(boltCount);
        this.scene.onWindowResize();
    }

    updateMovesDisplay() {
        const moveEl = document.getElementById('moves-count');
        const target = this.levelData?.minMoves || 8;

        let stars = 3;
        if (this.movesCount > target + 6) stars = 1;
        else if (this.movesCount > target + 2) stars = 2;

        const starsText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        const movesFa = window.toPersianDigits(this.movesCount);
        const targetFa = window.toPersianDigits(target);

        if (moveEl) {
            moveEl.innerHTML = `حرکت: <strong>${movesFa}</strong> <span style="opacity:0.65;">(هدف: ${targetFa})</span> &nbsp;|&nbsp; <span style="color:#ffd700;">${starsText}</span>`;
        }
    }

    handleBoltClick(boltIndex) {
        if (this.isAnimating) {
            // Rapid tap responsiveness: fast-forward lift animation if player taps target bolt quickly
            const onlyLifting = this.activeAnimations.length > 0 && this.activeAnimations.every(a => a.type === 'linear');
            if (onlyLifting) {
                const anims = [...this.activeAnimations];
                this.activeAnimations = [];
                anims.forEach(anim => {
                    if (anim.targetPos) anim.mesh.position.copy(anim.targetPos);
                    if (anim.onComplete) anim.onComplete();
                });
                this.isAnimating = false;
            } else {
                return;
            }
        }
        const targetBolt = this.bolts[boltIndex];
        if (!targetBolt) return;

        // Clear active hint visuals
        this.clearHintVisuals();

        // Scenario 1: Nothing selected yet -> Select contiguous matching nuts on top (BATCH SELECTION)
        if (this.selectedBoltIndex === null) {
            if (targetBolt.isCompleted || targetBolt.stack.length === 0) {
                this.triggerInvalidMoveFeedback(targetBolt);
                return;
            }
            this.selectTopBatch(targetBolt);
            return;
        }

        // Scenario 2: Clicking the SAME bolt again -> Deselect!
        if (this.selectedBoltIndex === boltIndex) {
            this.deselectTopBatch(targetBolt);
            return;
        }

        // Scenario 3: Clicking a DIFFERENT bolt
        const sourceBolt = this.bolts[this.selectedBoltIndex];
        const matchColor = this.selectedNuts[0]?.colorKey;
        const availableSpace = STACK_MAX - targetBolt.stack.length;

        const canAccept = (availableSpace > 0) && (
            targetBolt.stack.length === 0 ||
            targetBolt.stack[targetBolt.stack.length - 1].colorKey === matchColor
        );

        if (canAccept) {
            this.attemptBatchMove(sourceBolt, targetBolt);
        } else {
            // Smart Switch: If target bolt has nuts and is not completed, switch selection!
            if (targetBolt.stack.length > 0 && !targetBolt.isCompleted) {
                this.switchSelection(sourceBolt, targetBolt);
            } else {
                this.triggerInvalidMoveFeedback(targetBolt);
            }
        }
    }

    /**
     * Highlights all bolts in the scene that can legally accept matchColor
     */
    highlightValidDestinations(matchColor) {
        this.bolts.forEach(bolt => {
            if (bolt.boltIndex === this.selectedBoltIndex) return;
            const ring = bolt.group?.userData?.targetRingMesh;
            if (!ring) return;

            const canAccept = (bolt.stack.length < STACK_MAX) && (
                bolt.stack.length === 0 ||
                bolt.stack[bolt.stack.length - 1].colorKey === matchColor
            );

            if (canAccept && !bolt.isCompleted) {
                ring.material.color.setHex(0xffd700);
                ring.material.opacity = 0.85;
            } else {
                ring.material.opacity = 0.0;
            }
        });
    }

    clearTargetIndicators() {
        this.bolts.forEach(bolt => {
            const ring = bolt.group?.userData?.targetRingMesh;
            if (ring) {
                ring.material.opacity = 0.0;
                ring.material.color.setHex(0xffd700);
            }
        });
    }

    /**
     * Smart Switch Selection: Seamlessly puts current nuts down and lifts new bolt's nuts
     */
    switchSelection(sourceBolt, newTargetBolt) {
        this.clearTargetIndicators();
        const oldNuts = [...this.selectedNuts];
        const stack = sourceBolt.stack;
        const startIndex = stack.length - oldNuts.length;

        oldNuts.forEach((item, idx) => {
            const origY = this.scene.boltFactory.getNutY(startIndex + idx);
            this.activeAnimations.push({
                mesh: item.mesh,
                startPos: item.mesh.position.clone(),
                targetPos: new THREE.Vector3(sourceBolt.posX, origY, 0),
                progress: 0,
                duration: 0.16,
                type: 'linear'
            });
        });

        this.selectedBoltIndex = null;
        this.selectedNuts = [];
        this.selectTopBatch(newTargetBolt);
    }

    /**
     * Visceral Error Feedback: Spring wobble shake on hovered nuts + red flash on target bolt base
     */
    triggerInvalidMoveFeedback(targetBolt) {
        window.sounds.playError();
        if (navigator.vibrate) navigator.vibrate([35, 45, 35]);

        // Flash target base ring red
        const ring = targetBolt?.group?.userData?.targetRingMesh;
        if (ring) {
            ring.material.color.setHex(0xff3838);
            ring.material.opacity = 0.95;
            setTimeout(() => {
                ring.material.opacity = 0.0;
                ring.material.color.setHex(0xffd700);
            }, 300);
        }

        // Horizontal spring wobble shake on hovered nuts
        if (this.selectedNuts && this.selectedNuts.length > 0) {
            const sourceBolt = this.bolts[this.selectedBoltIndex];
            const baseX = sourceBolt ? sourceBolt.posX : 0;
            const startTime = performance.now();
            const wobbleDuration = 260;

            const wobbleAnim = () => {
                const elapsed = performance.now() - startTime;
                if (elapsed < wobbleDuration) {
                    const progress = elapsed / wobbleDuration;
                    const decay = 1 - progress;
                    const offset = Math.sin(progress * Math.PI * 6) * 0.14 * decay;
                    this.selectedNuts.forEach(item => {
                        item.mesh.position.x = baseX + offset;
                    });
                    requestAnimationFrame(wobbleAnim);
                } else {
                    this.selectedNuts.forEach(item => {
                        item.mesh.position.x = baseX;
                    });
                }
            };
            requestAnimationFrame(wobbleAnim);
        }
    }

    /**
     * Intelligent Batch Selection: Lifts all contiguous top nuts of the same color
     */
    selectTopBatch(bolt) {
        this.selectedBoltIndex = bolt.boltIndex;
        const stack = bolt.stack;
        const topItem = stack[stack.length - 1];
        const matchColor = topItem.colorKey;

        // Find how many matching nuts are on top
        const batch = [];
        for (let i = stack.length - 1; i >= 0; i--) {
            if (stack[i].colorKey === matchColor) {
                batch.unshift(stack[i]);
            } else {
                break;
            }
        }

        this.selectedNuts = batch;
        window.sounds.playSelect();
        if (navigator.vibrate) navigator.vibrate(15);

        // Highlight all valid drop destination bolts with golden pedestal rings!
        this.highlightValidDestinations(matchColor);

        // Animate all batch nuts lifting up
        this.isAnimating = true;
        const baseHoverY = this.scene.boltFactory.getHoverY();

        batch.forEach((item, idx) => {
            const hoverY = baseHoverY + idx * 0.44;
            this.activeAnimations.push({
                mesh: item.mesh,
                startPos: item.mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, hoverY, 0),
                progress: 0,
                duration: 0.22,
                type: 'linear',
                onComplete: () => {
                    if (idx === batch.length - 1) this.isAnimating = false;
                }
            });
        });
    }

    deselectTopBatch(bolt) {
        if (this.selectedNuts.length === 0) {
            this.selectedBoltIndex = null;
            this.clearTargetIndicators();
            return;
        }

        this.clearTargetIndicators();
        window.sounds.playSelect();
        this.isAnimating = true;
        const stack = bolt.stack;
        const startIndex = stack.length - this.selectedNuts.length;

        this.selectedNuts.forEach((item, idx) => {
            const originalY = this.scene.boltFactory.getNutY(startIndex + idx);
            this.activeAnimations.push({
                mesh: item.mesh,
                startPos: item.mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, originalY, 0),
                progress: 0,
                duration: 0.2,
                type: 'linear',
                onComplete: () => {
                    if (idx === this.selectedNuts.length - 1) {
                        this.selectedBoltIndex = null;
                        this.selectedNuts = [];
                        this.isAnimating = false;
                    }
                }
            });
        });
    }

    /**
     * Intelligent Batch Movement: Cascades nuts in a smooth stream
     */
    attemptBatchMove(sourceBolt, targetBolt) {
        this.clearTargetIndicators();
        const availableSpace = STACK_MAX - targetBolt.stack.length;
        if (availableSpace <= 0) {
            this.triggerInvalidMoveFeedback(targetBolt);
            return;
        }

        const matchColor = this.selectedNuts[0].colorKey;

        // Target must be empty OR top nut must match color
        if (targetBolt.stack.length > 0) {
            const targetTop = targetBolt.stack[targetBolt.stack.length - 1];
            if (targetTop.colorKey !== matchColor) {
                this.triggerInvalidMoveFeedback(targetBolt);
                return;
            }
        }

        // How many nuts can we move?
        const moveCount = Math.min(this.selectedNuts.length, availableSpace);
        const movingItems = this.selectedNuts.slice(this.selectedNuts.length - moveCount);
        const remainingItems = this.selectedNuts.slice(0, this.selectedNuts.length - moveCount);

        // Return unmoved excess nuts back down
        if (remainingItems.length > 0) {
            const startIndex = sourceBolt.stack.length - this.selectedNuts.length;
            remainingItems.forEach((item, idx) => {
                const origY = this.scene.boltFactory.getNutY(startIndex + idx);
                this.activeAnimations.push({
                    mesh: item.mesh,
                    startPos: item.mesh.position.clone(),
                    targetPos: new THREE.Vector3(sourceBolt.posX, origY, 0),
                    progress: 0,
                    duration: 0.18,
                    type: 'linear'
                });
            });
        }

        this.executeBatchMove(sourceBolt, targetBolt, movingItems);
    }

    executeBatchMove(sourceBolt, targetBolt, movingItems, isUndo = false) {
        this.isAnimating = true;

        if (!isUndo) {
            this.movesCount++;
            this.updateMovesDisplay();
            this.undoStack.push({
                from: sourceBolt.boltIndex,
                to: targetBolt.boltIndex,
                count: movingItems.length,
                colorKey: movingItems[0].colorKey
            });
        }

        // Remove from source stack
        for (let i = 0; i < movingItems.length; i++) {
            sourceBolt.stack.pop();
        }
        this.checkRevealTopMystery(sourceBolt);
        this.checkBoltCompletion(sourceBolt, true);

        // Add to target stack
        const startTargetIndex = targetBolt.stack.length;
        movingItems.forEach((item, idx) => {
            targetBolt.stack.push(item);
            item.mesh.userData.boltIndex = targetBolt.boltIndex;
            item.mesh.userData.currentBolt = targetBolt.boltIndex;
            item.mesh.userData.stackIndex = startTargetIndex + idx;
            item.mesh.children.forEach(child => {
                child.userData.boltIndex = targetBolt.boltIndex;
                child.userData.currentBolt = targetBolt.boltIndex;
            });
        });

        // Cascading animation for each nut
        const baseHoverY = this.scene.boltFactory.getHoverY();
        const colorHex = window.NUT_COLORS[movingItems[0].colorKey]?.hex || 0xffffff;

        window.sounds.playFlight();

        movingItems.forEach((item, idx) => {
            const staggerDelay = idx * 0.08; // Cascading delay
            const targetY = this.scene.boltFactory.getNutY(startTargetIndex + idx);
            const arcPeak = baseHoverY + 0.55 + idx * 0.2;

            this.activeAnimations.push({
                mesh: item.mesh,
                startX: sourceBolt.posX,
                endX: targetBolt.posX,
                hoverY: baseHoverY + idx * 0.44,
                arcPeak: arcPeak,
                targetY: targetY,
                progress: -staggerDelay, // Start after stagger
                duration: 0.42,
                type: 'arcMove',
                colorHex: colorHex,
                onComplete: () => {
                    window.sounds.playClink();
                    if (navigator.vibrate) navigator.vibrate(25);
                    item.mesh.position.set(targetBolt.posX, targetY, 0);

                    // When the last nut finishes landing:
                    if (idx === movingItems.length - 1) {
                        this.checkBoltCompletion(targetBolt, true);
                        this.selectedBoltIndex = null;
                        this.selectedNuts = [];
                        this.isAnimating = false;

                        // Check Win or Deadlock
                        const won = this.checkWinCondition();
                        if (!won) {
                            this.checkDeadlockStatus();
                        }
                    }
                }
            });
        });
    }

    async checkDeadlockStatus() {
        if (!window.api) return;
        const res = await window.api.checkDeadlock(this.bolts);
        if (res && res.isDeadlock) {
            this.toggleDeadlockBanner(true);
        } else {
            this.toggleDeadlockBanner(false);
        }
    }

    toggleDeadlockBanner(show) {
        const banner = document.getElementById('deadlock-banner');
        if (banner) {
            if (show) banner.classList.remove('hidden');
            else banner.classList.add('hidden');
        }
    }

    async requestHint() {
        if (this.isAnimating) return;

        // If a hint is already active, clicking again auto-executes the hint move!
        if (this.activeHint) {
            const { from, to } = this.activeHint;
            this.clearHintVisuals();
            const source = this.bolts[from];
            const target = this.bolts[to];
            if (source && target && source.stack.length > 0) {
                this.selectTopBatch(source);
                setTimeout(() => {
                    this.attemptBatchMove(source, target);
                }, 200);
            }
            return;
        }

        window.sounds.playSelect();
        const hintRes = await window.api.getHint(this.bolts);

        if (hintRes && hintRes.hasHint && hintRes.optimalMove) {
            const move = hintRes.optimalMove;
            this.activeHint = move;
            this.showHintVisuals(move.from, move.to);
        } else {
            window.sounds.playError();
            this.toggleDeadlockBanner(true);
        }
    }

    showHintVisuals(fromIdx, toIdx) {
        const fromBolt = this.bolts[fromIdx];
        const toBolt = this.bolts[toIdx];
        if (!fromBolt || !toBolt) return;

        // Highlight source bolt base with golden pulse
        const hintBadge = document.getElementById('hint-tooltip');
        if (hintBadge) {
            hintBadge.textContent = `💡 انتقال از پیچ ${fromIdx + 1} به پیچ ${toIdx + 1}`;
            hintBadge.classList.remove('hidden');
            setTimeout(() => hintBadge.classList.add('hidden'), 4000);
        }

        // Lift top nut slightly as a visual prompt
        if (fromBolt.stack.length > 0) {
            const topNut = fromBolt.stack[fromBolt.stack.length - 1];
            topNut.mesh.position.y += 0.2;
            setTimeout(() => {
                if (topNut.mesh && this.activeHint) {
                    topNut.mesh.position.y -= 0.2;
                }
            }, 1500);
        }
    }

    clearHintVisuals() {
        this.activeHint = null;
        const hintBadge = document.getElementById('hint-tooltip');
        if (hintBadge) hintBadge.classList.add('hidden');
    }

    checkRevealTopMystery(bolt) {
        if (!bolt || !bolt.stack || bolt.stack.length === 0) return;
        const topItem = bolt.stack[bolt.stack.length - 1];
        if (topItem && topItem.mesh && topItem.mesh.userData.isMystery) {
            this.scene.nutFactory.revealMysteryNut(topItem.mesh);
            topItem.colorKey = topItem.mesh.userData.colorKey;
            if (window.sounds && window.sounds.playMysteryReveal) {
                window.sounds.playMysteryReveal();
            }
            if (navigator.vibrate) navigator.vibrate([20, 50, 80]);
        }
    }

    checkBoltCompletion(bolt, playSound = true, createSpiral = true) {
        if (bolt.stack.length === STACK_MAX) {
            const firstColor = bolt.stack[0].colorKey;
            const allSame = bolt.stack.every(n => n.colorKey === firstColor);

            if (allSame) {
                if (!bolt.isCompleted) {
                    bolt.isCompleted = true;
                    const colorHex = window.NUT_COLORS[firstColor]?.hex || 0xffd32a;
                    const worldPos = new THREE.Vector3(bolt.posX, 0, 0);

                    if (createSpiral) {
                        this.scene.fx.createCompletedSpiral(bolt.boltIndex, worldPos, colorHex);
                    }
                    if (playSound) {
                        window.sounds.playBoltComplete();
                        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
                    }
                }
                return true;
            }
        }

        // Not completed
        if (bolt.isCompleted) {
            bolt.isCompleted = false;
            this.scene.fx.removeCompletedSpiral(bolt.boltIndex);
        }
        return false;
    }

    checkWinCondition() {
        let totalNuts = 0;
        for (let bolt of this.bolts) {
            totalNuts += bolt.stack.length;
            if (bolt.stack.length > 0) {
                if (bolt.stack.length !== STACK_MAX) return false;
                const firstColor = bolt.stack[0].colorKey;
                if (!bolt.stack.every(n => n.colorKey === firstColor)) return false;
            }
        }

        if (totalNuts === 0) return false;

        // VICTORY!
        window.sounds.playWin();
        if (navigator.vibrate) navigator.vibrate([60, 80, 60, 100, 150]);
        this.scene.fx.spawnVictoryConfetti();

        // Calculate stars based on efficiency
        const target = this.levelData.minMoves || 8;
        let stars = 3;
        if (this.movesCount > target + 6) stars = 1;
        else if (this.movesCount > target + 2) stars = 2;

        const starEl = document.getElementById('win-stars');
        if (starEl) {
            starEl.innerHTML = '';
            for (let i = 0; i < 3; i++) {
                const sSpan = document.createElement('span');
                sSpan.className = 'win-star-item ' + (i < stars ? 'earned' : 'empty');
                sSpan.textContent = i < stars ? '★' : '☆';
                starEl.appendChild(sSpan);
            }
        }

        // Sequential Dopamine Star Popping
        setTimeout(() => {
            const starItems = document.querySelectorAll('.win-star-item.earned');
            starItems.forEach((item, idx) => {
                setTimeout(() => {
                    item.classList.add('pop-active');
                    if (window.sounds?.playStarPop) window.sounds.playStarPop(idx);
                    if (navigator.vibrate) navigator.vibrate(40);
                }, idx * 280);
            });
        }, 400);

        // Persist victory & advance to next stage in browser memory
        const nextLevel = this.currentLevelIndex + 1;
        localStorage.setItem('persian_nut_last_level', nextLevel);
        if (this.profile) {
            this.profile.lastLevelPlayed = nextLevel;
            if (nextLevel > (this.profile.highestLevel || 1)) {
                this.profile.highestLevel = nextLevel;
            }
            if (window.api) {
                window.api.saveProfile({
                    lastLevelPlayed: nextLevel,
                    highestLevel: this.profile.highestLevel
                });
            }
        }

        // Claim Rewards from API with pleasant rolling counter
        if (window.api) {
            window.api.claimWinReward(stars).then(reward => {
                const coinEl = document.getElementById('win-coins-earned');
                const totalReward = reward.coinsEarned || 150;
                let currentCount = 0;
                const countInterval = setInterval(() => {
                    currentCount += Math.ceil(totalReward / 12);
                    if (currentCount >= totalReward) {
                        currentCount = totalReward;
                        clearInterval(countInterval);
                    }
                    if (window.sounds?.playCoinTick) window.sounds.playCoinTick();
                    if (coinEl) coinEl.textContent = `+${window.toPersianDigits(currentCount)} سکه شاهی`;
                }, 45);
                this.loadProfile();
            });
        }

        setTimeout(() => {
            this.toggleModal('win-modal', true);
        }, 500);
        return true;
    }

    undoMove() {
        if (this.isAnimating || this.undoStack.length === 0) {
            window.sounds.playError();
            return;
        }

        if (this.selectedBoltIndex !== null) {
            this.deselectTopBatch(this.bolts[this.selectedBoltIndex]);
        }

        const lastMove = this.undoStack.pop();
        const fromBolt = this.bolts[lastMove.to];   // reverse
        const toBolt = this.bolts[lastMove.from];

        if (!fromBolt || !toBolt || fromBolt.stack.length === 0) return;

        const movingItems = fromBolt.stack.slice(fromBolt.stack.length - lastMove.count);
        this.executeBatchMove(fromBolt, toBolt, movingItems, true);
        this.toggleDeadlockBanner(false);
    }

    restartLevel() {
        if (this.isAnimating) return;
        this.loadLevel(this.currentLevelIndex);
    }

    nextLevel() {
        const nextIdx = this.currentLevelIndex + 1;
        this.loadLevel(nextIdx);
    }

    addExtraBolt() {
        if (this.isAnimating || this.extraBoltsAdded >= 2) {
            window.sounds.playError();
            return;
        }

        this.extraBoltsAdded++;
        const newIdx = this.bolts.length;
        const boltCount = newIdx + 1;
        const startX = -((boltCount - 1) * this.boltSpacing) / 2;

        // Reposition all bolts smoothly
        this.bolts.forEach((b, idx) => {
            const posX = startX + idx * this.boltSpacing;
            b.posX = posX;
            b.group.position.x = posX;
            b.stack.forEach(n => {
                n.mesh.position.x = posX;
            });
            if (b.isCompleted) {
                this.scene.fx.removeCompletedSpiral(b.boltIndex);
                this.scene.fx.createCompletedSpiral(b.boltIndex, new THREE.Vector3(posX, 0, 0));
            }
        });

        // Add new empty bolt
        const newPosX = startX + newIdx * this.boltSpacing;
        const newGroup = this.scene.boltFactory.createBolt(newIdx, STACK_MAX);
        newGroup.position.set(newPosX, 0, 0);
        this.scene.scene.add(newGroup);

        this.bolts.push({
            boltIndex: newIdx,
            group: newGroup,
            posX: newPosX,
            stack: [],
            isCompleted: false
        });

        window.sounds.playSelect();
        this.scene.onWindowResize();
        this.toggleDeadlockBanner(false);
    }

    async loadDailyChallenge() {
        if (!window.api) return;
        window.sounds.playSelect();
        const daily = await window.api.getDailyChallenge();
        if (daily && daily.bolts) {
            this.loadLevel(999, {
                titleFa: daily.titleFa,
                titleEn: daily.titleEn,
                bolts: daily.bolts,
                minMoves: daily.minMoves
            });
        }
    }

    async openShop() {
        if (!window.api) return;
        window.sounds.playSelect();
        const shopData = await window.api.getShop();
        this.renderShop(shopData);
        this.toggleModal('shop-modal', true);
    }

    renderShop(shopData) {
        const listEl = document.getElementById('shop-items-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        (shopData.items || []).forEach(item => {
            const card = document.createElement('div');
            card.className = 'shop-card';
            card.innerHTML = `
                <div class="shop-card-info">
                    <h4>${item.nameFa}</h4>
                    <p>${item.descFa}</p>
                </div>
                <div class="shop-card-action">
                    ${item.unlocked
                    ? `<button class="equipped-btn" disabled>فعال / مجهز</button>`
                    : `<button class="buy-btn" onclick="window.gameController.buyShopItem('${item.id}')">${window.toPersianDigits(item.price)} 🪙</button>`
                }
                </div>
            `;
            listEl.appendChild(card);
        });
    }

    async buyShopItem(itemId) {
        if (!window.api) return;
        const res = await window.api.buyItem(itemId);
        if (res && res.success) {
            window.sounds.playBoltComplete();
            this.loadProfile();
            this.openShop();
        } else {
            window.sounds.playError();
        }
    }

    toggleSound() {
        const muted = window.sounds.toggleMute();
        const btn = document.getElementById('btn-sound');
        if (btn) btn.textContent = muted ? '🔇' : '🔊';
    }

    toggleModal(modalId, show) {
        const modal = document.getElementById(modalId);
        if (modal) {
            if (show) modal.classList.remove('hidden');
            else modal.classList.add('hidden');
        }
    }

    updateAnimations(delta) {
        for (let i = this.activeAnimations.length - 1; i >= 0; i--) {
            const anim = this.activeAnimations[i];
            anim.progress += delta / anim.duration;

            // Wait if progress is negative (stagger delay)
            if (anim.progress < 0) continue;

            if (anim.type === 'linear') {
                const t = Math.min(1, anim.progress);
                const ease = t * (2 - t);
                anim.mesh.position.lerpVectors(anim.startPos, anim.targetPos, ease);
                anim.mesh.rotation.y += delta * 6;
            } else if (anim.type === 'arcMove') {
                const t = Math.min(1, anim.progress);

                if (t < 0.6) {
                    const subT = t / 0.6;
                    const easeX = Math.sin((subT * Math.PI) / 2);
                    const currentX = anim.startX + (anim.endX - anim.startX) * easeX;
                    const arcY = anim.hoverY + Math.sin(subT * Math.PI) * 0.45;
                    anim.mesh.position.set(currentX, arcY, 0);
                    anim.mesh.rotation.y += delta * 12;
                    anim.mesh.rotation.z = (anim.endX - anim.startX) * 0.15 * Math.sin(subT * Math.PI);

                    // Spawn flight trail
                    this.scene.fx.spawnTrailParticle(anim.mesh.position, anim.colorHex);
                } else {
                    const subT = (t - 0.6) / 0.4;
                    const easeY = subT * subT;
                    const currentY = anim.hoverY + (anim.targetY - anim.hoverY) * easeY;
                    anim.mesh.position.set(anim.endX, currentY, 0);
                    anim.mesh.rotation.z = 0;
                    anim.mesh.rotation.y += delta * 18;
                }
            }

            if (anim.progress >= 1) {
                if (anim.onComplete) anim.onComplete();
                this.activeAnimations.splice(i, 1);
            }
        }

        if (this.activeAnimations.length === 0 && this.isAnimating) {
            this.isAnimating = false;
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.gameController = new GameController();
});
