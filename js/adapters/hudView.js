/**
 * Persian Royal Nut Sort 3D - 2D DOM HUD & Modal View Presenter
 * Clean Architecture Interface Adapter Layer: Pure DOM Presenter.
 * Dispatches UI interactions to GameUseCases and updates DOM reactively.
 * Zero game rules logic, zero 3D Three.js logic.
 */

(function (global) {
    'use strict';

    class DOMHUDView {
        constructor(config, feedback) {
            this.config = config || global.GameConfig;
            this.feedback = feedback || null;
            this.timerPool = new Set();
            this.activeToastTimer = null;
            this.coinRollInterval = null;
        }

        // ====================================================================
        // Timer Management (Prevents Timer Leaks & Races)
        // ====================================================================

        safeTimeout(fn, delay) {
            const id = setTimeout(() => {
                this.timerPool.delete(id);
                fn();
            }, delay);
            this.timerPool.add(id);
            return id;
        }

        clearAllTimers() {
            this.timerPool.forEach(id => clearTimeout(id));
            this.timerPool.clear();
            if (this.activeToastTimer) {
                clearTimeout(this.activeToastTimer);
                this.activeToastTimer = null;
            }
            if (this.coinRollInterval) {
                clearInterval(this.coinRollInterval);
                this.coinRollInterval = null;
            }
        }

        // ====================================================================
        // HUD Updates
        // ====================================================================

        renderLevelInfo(snapshot) {
            const titleEl = document.getElementById('level-title');
            if (titleEl) {
                titleEl.textContent = snapshot.levelTitleFa || `مرحله ${global.toPersianDigits(snapshot.levelId)}`;
            }
            this.updateMovesDisplay(snapshot.movesCount, snapshot.minMovesTarget);
            this.updateProfileDisplay(snapshot.profile);
            this.toggleDeadlockBanner(snapshot.isDeadlock);
            this.toggleModal('win-modal', false);
        }

        updateMovesDisplay(movesCount, targetMoves) {
            const moveEl = document.getElementById('moves-count');
            if (!moveEl) return;

            let stars = 3;
            if (movesCount > targetMoves + this.config.ECONOMY.STAR_2_DELTA) stars = 1;
            else if (movesCount > targetMoves + this.config.ECONOMY.STAR_3_DELTA) stars = 2;

            const starsText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
            const movesFa = global.toPersianDigits(movesCount);
            const targetFa = global.toPersianDigits(targetMoves);

            moveEl.innerHTML = `حرکت: <strong>${movesFa}</strong> <span style="opacity:0.65;">(هدف: ${targetFa})</span> &nbsp;|&nbsp; <span style="color:${this.config.COLORS.GOLDEN_HEX_STRING};">${starsText}</span>`;
        }

        updateProfileDisplay(profile) {
            const currentName = profile.name || this.config.STRINGS_FA.DEFAULT_PLAYER_NAME;

            document.querySelectorAll('#player-display-name, .player-name-val').forEach(el => {
                el.textContent = currentName;
            });

            document.querySelectorAll('.player-coins').forEach(el => {
                el.textContent = global.toPersianDigits(profile.coins || 0);
            });

            document.querySelectorAll('.player-title').forEach(el => {
                el.textContent = profile.title || '';
            });

            document.querySelectorAll('.player-level').forEach(el => {
                el.textContent = `سطح ${global.toPersianDigits(profile.level || 1)}`;
            });
        }

        updateBoosterState(extraBoltsCount) {
            const btn = document.getElementById('btn-add-bolt');
            if (btn && extraBoltsCount >= this.config.PHYSICS.MAX_EXTRA_BOLTS) {
                btn.classList.add('disabled');
                btn.style.opacity = '0.5';
            } else if (btn) {
                btn.classList.remove('disabled');
                btn.style.opacity = '1.0';
            }
        }

        // ====================================================================
        // Notifications & Toasts
        // ====================================================================

        showToast(message, duration) {
            const dur = duration || this.config.ANIMATION.TOAST_DEFAULT_DURATION_MS;
            const toast = document.getElementById('royal-toast');
            const msgEl = document.getElementById('toast-message');
            if (!toast || !msgEl) return;

            msgEl.textContent = message;
            toast.classList.remove('hidden');

            if (this.activeToastTimer) clearTimeout(this.activeToastTimer);
            this.activeToastTimer = setTimeout(() => {
                toast.classList.add('hidden');
                this.activeToastTimer = null;
            }, dur);
        }

        // ====================================================================
        // Deadlock & Hints
        // ====================================================================

        toggleDeadlockBanner(show) {
            const banner = document.getElementById('deadlock-banner');
            if (banner) {
                if (show) banner.classList.remove('hidden');
                else banner.classList.add('hidden');
            }
        }

        showHintBadge(fromIdx, toIdx) {
            const badge = document.getElementById('hint-tooltip');
            if (!badge) return;

            const fromFa = global.toPersianDigits(fromIdx + 1);
            const toFa = global.toPersianDigits(toIdx + 1);
            badge.textContent = this.config.STRINGS_FA.HINT_MOVE_TEMPLATE(fromFa, toFa);
            badge.classList.remove('hidden');

            this.safeTimeout(() => {
                badge.classList.add('hidden');
            }, this.config.ANIMATION.HINT_BANNER_TIMEOUT_MS);
        }

        hideHintBadge() {
            const badge = document.getElementById('hint-tooltip');
            if (badge) badge.classList.add('hidden');
        }

        // ====================================================================
        // Modals Management
        // ====================================================================

        toggleModal(modalId, show) {
            const modal = document.getElementById(modalId);
            if (modal) {
                if (show) modal.classList.remove('hidden');
                else modal.classList.add('hidden');
            }
        }

        showVictoryModal(stars, totalReward, onClaimRewards) {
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

            // Sequential Dopamine Star Popping (paced cleanly after modal appears)
            const modalDelay = this.config.ANIMATION.MODAL_OPEN_DELAY_MS;
            this.safeTimeout(() => {
                const starItems = document.querySelectorAll('.win-star-item.earned');
                starItems.forEach((item, idx) => {
                    this.safeTimeout(() => {
                        item.classList.add('pop-active');
                        if (global.sounds?.playStarPop) global.sounds.playStarPop(idx);
                        // Victory stars are visual/audio only; never vibrate during the win celebration.
                    }, idx * this.config.ANIMATION.STAR_POP_STAGGER_MS);
                });
            }, modalDelay + this.config.ANIMATION.STAR_POP_INITIAL_DELAY_MS);

            // Rolling coin reward counter (begins once modal opens, never while hidden)
            const coinEl = document.getElementById('win-coins-earned');
            if (coinEl) {
                coinEl.textContent = `+${global.toPersianDigits(0)} ${this.config.STRINGS_FA.COINS_EARNED_SUFFIX}`;
            }

            if (this.coinRollInterval) {
                clearInterval(this.coinRollInterval);
                this.coinRollInterval = null;
            }

            this.safeTimeout(() => {
                this.toggleModal('win-modal', true);
                if (onClaimRewards) onClaimRewards();

                if (totalReward > 0) {
                    let currentCount = 0;
                    const increment = Math.max(1, Math.ceil(totalReward / 10));
                    this.coinRollInterval = setInterval(() => {
                        currentCount += increment;
                        if (currentCount >= totalReward) {
                            currentCount = totalReward;
                            clearInterval(this.coinRollInterval);
                            this.coinRollInterval = null;
                        }
                        if (global.sounds?.playCoinTick) global.sounds.playCoinTick();
                        if (coinEl) {
                            coinEl.textContent = `+${global.toPersianDigits(currentCount)} ${this.config.STRINGS_FA.COINS_EARNED_SUFFIX}`;
                        }
                    }, Math.max(60, this.config.ANIMATION.COIN_ROLL_INTERVAL_MS));
                }
            }, modalDelay);
        }

        updateSplashProgress(percent, statusText) {
            const bar = document.getElementById('splash-progress-bar');
            const text = document.getElementById('splash-status-text');
            if (bar) bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
            if (text && statusText) text.textContent = statusText;
        }

        hideSplash(onComplete) {
            const splash = document.getElementById('royal-splash');
            if (!splash) {
                if (onComplete) onComplete();
                return;
            }
            this.updateSplashProgress(100, 'ورود به تالار شاهی...');
            this.safeTimeout(() => {
                splash.classList.add('fade-out');
                this.safeTimeout(() => {
                    splash.style.display = 'none';
                    if (onComplete) onComplete();
                }, 600);
            }, 300);
        }

        openWelcomeModal(isEditMode, currentLevel, currentName) {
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
                if (inputEl) inputEl.value = currentName || '';
                if (resumeBox) resumeBox.classList.add('hidden');
                if (closeBtn) closeBtn.classList.remove('hidden');
                if (saveLabel) saveLabel.textContent = '✨ ثبت و ذخیره نام جدید';
            } else {
                if (titleEl) titleEl.textContent = 'به بازی مهره‌چین سلطنتی پارسی خوش آمدید';
                if (descEl) descEl.textContent = 'لطفاً نام یا لقب شاهی خود را وارد نمایید تا تمام دستاوردها، سکه‌ها و پیشرفت مراحل شما در این مرورگر جاودانه ثبت شود:';
                if (inputEl) inputEl.value = '';
                const hasSavedProgress = currentLevel && currentLevel > 1 && localStorage.getItem('persian_nut_last_level');
                if (hasSavedProgress && resumeBox && resumeText) {
                    resumeText.innerHTML = `ادامه از آخرین مرحله ذخیره‌شده: <strong>مرحله ${global.toPersianDigits(currentLevel)}</strong>`;
                    resumeBox.classList.remove('hidden');
                } else if (resumeBox) {
                    resumeBox.classList.add('hidden');
                }
                if (closeBtn) closeBtn.classList.add('hidden');
                if (saveLabel) saveLabel.innerHTML = '<svg class="royal-icon inline-icon"><use href="#icon-crown"/></svg> ورود به تالار شاهی و ثبت نام';
            }

            modal.classList.remove('hidden');
            this.safeTimeout(() => inputEl?.focus(), 250);
        }

        renderShopItems(items, onBuyItem) {
            const listEl = document.getElementById('shop-items-list');
            if (!listEl) return;
            listEl.innerHTML = '';

            (items || []).forEach(item => {
                const card = document.createElement('div');
                card.className = 'shop-card';

                const buyBtnHtml = item.unlocked
                    ? `<button class="equipped-btn" disabled>فعال / مجهز</button>`
                    : `<button class="buy-btn" data-item-id="${item.id}">${global.toPersianDigits(item.price)} <svg class="royal-icon inline-icon"><use href="#icon-coin"/></svg></button>`;

                card.innerHTML = `
                    <div class="shop-card-info">
                        <h4>${item.nameFa}</h4>
                        <p>${item.descFa}</p>
                    </div>
                    <div class="shop-card-action">
                        ${buyBtnHtml}
                    </div>
                `;

                const btn = card.querySelector('.buy-btn');
                if (btn) {
                    btn.addEventListener('click', () => onBuyItem(item.id));
                }

                listEl.appendChild(card);
            });
        }

        renderTrophyRoom(trophies = [], unlockedIds = []) {
            const listEl = document.getElementById('trophy-grid-list');
            if (!listEl) return;
            listEl.innerHTML = '';

            trophies.forEach(trophy => {
                const isUnlocked = unlockedIds.includes(trophy.id);
                const card = document.createElement('div');
                card.className = `trophy-card ${isUnlocked ? 'unlocked' : 'locked'}`;

                const statusHtml = isUnlocked
                    ? '<span class="trophy-badge-status">دریافت شده ✓</span>'
                    : '<span class="trophy-badge-status"><svg class="royal-icon inline-icon" style="width:13px;height:13px;"><use href="#icon-lock"/></svg> قفل شده</span>';

                card.innerHTML = `
                    <div class="trophy-card-icon">
                        <svg class="royal-icon" style="width:26px;height:26px;"><use href="#${trophy.icon || 'icon-trophy'}"/></svg>
                    </div>
                    <div class="trophy-card-info" style="flex:1;">
                        <h4>${trophy.titleFa}</h4>
                        <p>${trophy.descFa}</p>
                        ${statusHtml}
                    </div>
                `;
                listEl.appendChild(card);
            });
        }

        showTrophyCelebrationModal(trophy, onClaim) {
            const modal = document.getElementById('trophy-celebration-modal');
            const titleEl = document.getElementById('celebration-title');
            const descEl = document.getElementById('celebration-desc');
            const rewardEl = document.getElementById('celebration-reward');
            const claimBtn = document.getElementById('btn-claim-trophy');

            if (!modal) return;
            if (titleEl) titleEl.textContent = `«${trophy.titleFa}»`;
            if (descEl) descEl.textContent = trophy.descFa;
            if (rewardEl) rewardEl.textContent = `+${global.toPersianDigits(trophy.rewardCoins || 50)} سکه شاهی پاداش افتخار`;

            if (claimBtn) {
                claimBtn.onclick = () => {
                    modal.classList.add('hidden');
                    claimBtn.onclick = null;
                    if (typeof onClaim === 'function') onClaim();
                };
            }
            modal.classList.remove('hidden');
        }
    }

    // Universal Export
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = DOMHUDView;
    }
    if (typeof global !== 'undefined') {
        global.DOMHUDView = DOMHUDView;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
