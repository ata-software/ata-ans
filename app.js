/**
 * ATA - Apple iOS Inspired Secret Fortune Web Application
 * Core Application Logic & Secret Mechanic
 */

(function () {
    "use strict";

    // =========================================================================
    // CONSTANTS & CONFIGURATION
    // =========================================================================
    // The secret text must never be revealed in the UI
    const SECRET_TEXT = "Kul euzü birabbin nas";

    // Normal playful / fortune responses
    const NORMAL_RESPONSES = [
        "Bence evet.",
        "Bunun cevabı yakında ortaya çıkacak.",
        "الساحر düşünüyor...",
        "Kesin bir cevap vermek zor.",
        "Bunu tekrar düşünmelisin.",
        "Cevap sandığından daha yakın.",
        "Evet, olabilir.",
        "Hayır.",
        "Bence şansını dene.",
        "İşaretler olumlu yönde.",
        "Şu an bunu açıklamak için çok erken.",
        "Kalbinin sesini dinle.",
        "Zamanı geldiğinde her şeyi anlayacaksın.",
        "Büyük ihtimalle evet.",
        "Buna şüpheyle yaklaşmalısın.",
        "İç sesin sana doğruyu fısıldıyor.",
        "Gelecek henüz yazılmadı, karar senin.",
        "Kesinlikle öyle.",
        "Pek olası görünmüyor.",
        "Cevap senin içinde saklı.",
        "Bunu başka bir zaman tekrar sor.",
        "Her şey senin elinde.",
        "Gözlerini aç ve işaretleri takip et.",
        "Kader bu konuda senin yanında.",
        "Bekle ve gör, sabır en iyi cevaptır.",
        "Şüphelerin yersiz değil.",
        "Gülümse, çünkü cevap seni sevindirecek."
    ];

    // Rotate the normal preface after each successful secret reply, including
    // across app restarts. Failed attempts do not consume a preface.
    const NORMAL_INDEX_KEY = "ata_normal_response_index_v1";
    let normalResponseIndex = 0;
    try {
        const stored = Number(localStorage.getItem(NORMAL_INDEX_KEY));
        if (Number.isSafeInteger(stored) && stored >= 0) {
            normalResponseIndex = stored % NORMAL_RESPONSES.length;
        }
    } catch (_) {}
    function nextNormalResponse() {
        const response = NORMAL_RESPONSES[normalResponseIndex];
        normalResponseIndex = (normalResponseIndex + 1) % NORMAL_RESPONSES.length;
        try { localStorage.setItem(NORMAL_INDEX_KEY, String(normalResponseIndex)); } catch (_) {}
        return response;
    }

    // LocalStorage Keys
    const STORAGE_SETTINGS_KEY = "ata_settings_v3";
    const STORAGE_HISTORY_KEY = "ata_chat_history_v2";

    // Default Settings (İlk açılışta Tam Ekran ve Aydınlık Mod)
    const defaultSettings = {
        theme: "dark", // 'light' | 'dark' | 'kurt'
        sound: true,
        animations: true
    };

    let settings = Object.assign({}, defaultSettings);

    // =========================================================================
    // SECRET MECHANISM STATE (PETER ANSWERS MECHANIC)
    // =========================================================================
    let isSecretMode = false;
    let isSecretLocked = false; // When true, the full petition has been auto-completed
    let secretAnswer = ""; // Secret answer hidden behind the mask
    let lastSpaceTimestamp = 0;
    let lastKeyWasSpace = false;
    let lastHandledSpaceTime = 0;
    const PETITION_TARGET = "Kul euzü birabbin nas";

    // α1Q lockout state
    let failedAttemptsCount = 0;
    let isSecurityLocked = false;
    let isCountingDown = false;
    let isSending = false;
    let introPending = true;

    // Suspicious responses for unauthorized manual petition entry
    const SUSPICIOUS_RESPONSES = [
        "Büyücü seni tanımadı. Bu gölge yabancı.",
        "Büyücü senden şüphelendi. Tılsım seni tanımıyor.",
        "Tılsım karardı. Karanlık kapı sana kapalı."
    ];
    let suspiciousIndex = 0;

    // Responses when petition is missing or written incorrectly without the secret trick
    const INVALID_PETITION_RESPONSES = [
        "Şu Nas Suresini Doğru Yazmaya Başladığında Bende Sana Doğru Cevaplar Vereceğim.",
        "Okuma Yazma Öğrenemeden Benden Müneccimlik Mi Bekliyorsun? Git Ve Şu Nas Suresini Doğru Yaz.",
        "Yoruldum Artık Doğru Yaz Şu Metni!!!"
    ];
    let invalidPetitionIndex = 0;

    /**
     * Check if someone manually typed "ATA lütfen bana bunu cevapla" or "ATA lütfen bunu cevapla"
     * Case-insensitive, handles Turkish characters (I/ı, İ/i, Ü/ü, etc.)
     */
    function isManualPetitionAttempt(text) {
        if (!text) return false;
        const norm = text
            .toLocaleLowerCase("tr-TR")
            .replace(/['".,!?;:\-_*#+~`]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        return norm === "kul euzü birabbin nas" || norm === "kul euzu birabbin nas" ||
               /(?:ata|الساحر)\s+l[üu]tfen\s+(bana\s+)?bunu\s+cevapla/i.test(norm) ||
               /(?:ata|الساحر)\s+l[üu]tfen\s+cevapla/i.test(norm) ||
               norm === "ata lütfen bana bunu cevapla" ||
               norm === "ata lütfen bunu cevapla" ||
               norm === "ata lutfen bana bunu cevapla" ||
               norm === "ata lutfen bunu cevapla";
    }

    function getMaskedText(length) {
        if (length <= 0) return "";
        let result = "";
        while (result.length < length) {
            result += (result.length ? PETITION_TARGET.toLocaleLowerCase("tr-TR") : PETITION_TARGET) + " ";
        }
        return result.substring(0, length);
    }

    // =========================================================================
    // DOM ELEMENTS
    // =========================================================================
    const questionInput = document.getElementById("questionInput");
    const petitionInput = document.getElementById("petitionInput");
    const sendBtn = document.getElementById("sendBtn");
    const chatViewport = document.getElementById("chatViewport");
    const messagesStream = document.getElementById("messagesStream");
    const typingBubbleWrap = document.getElementById("typingBubbleWrap");
    const welcomeCard = document.getElementById("welcomeCard");
    const statusClock = document.getElementById("statusClock");
    const metaThemeColor = document.getElementById("metaThemeColor");
    const deviceWrapper = document.getElementById("deviceWrapper");

    // Modals & Sheets
    const settingsBtn = document.getElementById("settingsBtn");
    const closeSettingsBtn = document.getElementById("closeSettingsBtn");
    const settingsModal = document.getElementById("settingsModal");
    const themeSegmented = document.getElementById("themeSegmented");
    const soundToggle = document.getElementById("soundToggle");
    const animToggle = document.getElementById("animToggle");

    const infoBtn = document.getElementById("infoBtn");
    const closeInfoBtn = document.getElementById("closeInfoBtn");
    const infoModal = document.getElementById("infoModal");

    const iosAlert = document.getElementById("iosAlert");
    const alertTitle = document.getElementById("alertTitle");
    const alertMessage = document.getElementById("alertMessage");
    const alertOkBtn = document.getElementById("alertOkBtn");
    const alertCancelBtn = document.getElementById("alertCancelBtn");
    const alertInput = document.getElementById("alertInput");

    // =========================================================================
    // WEB AUDIO API - APPLE STYLE SOUND SYNTHESIS
    // =========================================================================
    let audioCtx = null;

    function getAudioContext() {
        if (!audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                audioCtx = new AudioContextClass();
            }
        }
        if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume();
        }
        return audioCtx;
    }

    /**
     * Synthesize Apple iMessage 'Swoosh' Sent Sound
     */
    function playSentSound() {
        if (!settings.sound) return;
        try {
            const ctx = getAudioContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = "sine";
            // Ascending pitch swoop
            osc.frequency.setValueAtTime(480, now);
            osc.frequency.exponentialRampToValueAtTime(960, now + 0.12);

            gain.gain.setValueAtTime(0.01, now);
            gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + 0.16);
        } catch (e) {
            // Audio context not allowed or failed
        }
    }

    /**
     * Synthesize Apple iMessage 'Note' Received Sound
     */
    function playReceivedSound() {
        if (!settings.sound) return;
        try {
            const ctx = getAudioContext();
            if (!ctx) return;

            const now = ctx.currentTime;

            // Dual tone marimba chime (E6 and G#6)
            const freqs = [1318.5, 1661.2];
            freqs.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = "sine";
                osc.frequency.setValueAtTime(freq, now + idx * 0.07);

                gain.gain.setValueAtTime(0, now + idx * 0.07);
                gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.07 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(now + idx * 0.07);
                osc.stop(now + idx * 0.07 + 0.36);
            });
        } catch (e) {
            // Silently ignore audio errors
        }
    }

    // Settings persistence
    function loadSavedSettings() {
        try {
            const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
            if (saved) {
                settings = Object.assign({}, defaultSettings, JSON.parse(saved));
                if (Object.prototype.hasOwnProperty.call(settings,"desktopFrame")) { delete settings.desktopFrame; saveSettings(); }
            }
        } catch (e) {
            settings = Object.assign({}, defaultSettings);
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) { }
    }

    function applyTheme() {
        let activeMode = settings.theme;
        // Migrate legacy "system" value to "kurt"
        if (activeMode === "system") {
            activeMode = "kurt";
            settings.theme = "kurt";
            saveSettings();
        }

        document.documentElement.setAttribute("data-theme", activeMode);

        if (metaThemeColor) {
            let color = "#eee6d9";
            if (activeMode === "dark") color = "#100b0f";
            if (activeMode === "kurt") color = "#130406";
            metaThemeColor.setAttribute("content", color);
        }

        // Update segmented control buttons
        if (themeSegmented) {
            const buttons = themeSegmented.querySelectorAll(".seg-btn");
            buttons.forEach(btn => {
                btn.classList.toggle("active", btn.getAttribute("data-value") === settings.theme);
            });
        }
    }

    function applySettings() {
        applyTheme();

        if (soundToggle) soundToggle.checked = settings.sound;
        if (animToggle) animToggle.checked = settings.animations;

        if (deviceWrapper) deviceWrapper.classList.add("full-mode");

        // Handle animation preference
        document.body.classList.toggle("reduced-motion", !settings.animations);
    }

    // System theme change listener
    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
            if (settings.theme === "system") {
                applyTheme();
            }
        });
    }

    // =========================================================================
    // STATUS CLOCK & BATTERY INDICATOR
    // =========================================================================
    function updateClock() {
        if (!statusClock) return;
        const now = new Date();
        let hours = now.getHours();
        let minutes = now.getMinutes();
        const formatted = (hours < 10 ? "0" : "") + hours + ":" + (minutes < 10 ? "0" : "") + minutes;
        statusClock.textContent = formatted;
    }
    setInterval(updateClock, 1000);
    updateClock();

    function initBattery() {
        const levelBar = document.getElementById("batteryLevelBar");

        function updateBatteryDisplay(level) {
            const pct = Math.round(level * 100);
            if (levelBar) {
                levelBar.style.width = Math.max(12, Math.min(100, pct)) + "%";
            }
        }

        if (navigator.getBattery) {
            navigator.getBattery().then(battery => {
                updateBatteryDisplay(battery.level, battery.charging);
                battery.addEventListener("levelchange", () => updateBatteryDisplay(battery.level, battery.charging));
                battery.addEventListener("chargingchange", () => updateBatteryDisplay(battery.level, battery.charging));
            }).catch(() => {
                updateBatteryDisplay(0.98, false);
            });
        } else {
            updateBatteryDisplay(0.98, false);
        }
    }
    initBattery();

    // =========================================================================
    // SECRET MECHANIC LOGIC (PETER ANSWERS MECHANIC)
    // =========================================================================

    /**
     * Reset secret answer state
     */
    function resetSecretFlags() {
        isSecretMode = false;
        isSecretLocked = false;
        secretAnswer = "";
        lastSpaceTimestamp = 0;
        lastKeyWasSpace = false;
        lastHandledSpaceTime = 0;
    }

    /**
     * Update Send Button Disabled state
     */
    function updateSendButton() {
        if (isSending || isCountingDown || isSecurityLocked || introPending) {
            sendBtn.disabled = true;
            return;
        }
        const hasText = questionInput.value.trim().length > 0;
        sendBtn.disabled = !hasText;
    }

    // -------------------------------------------------------------------------
    // 1. SORU (QUESTION) INPUT HANDLERS
    // -------------------------------------------------------------------------
    questionInput.addEventListener("keydown", function (e) {
        // Enter key moves focus to Rica (petition) input or sends if petition is filled
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (petitionInput.value.trim().length > 0) {
                handleSend();
            } else {
                petitionInput.focus();
            }
        }
    });

    questionInput.addEventListener("input", function () {
        updateSendButton();
    });

    // -------------------------------------------------------------------------
    // 2. RICA (PETITION) INPUT HANDLERS - SECRET MASKING & DOUBLE-SPACE COMPLETION
    // -------------------------------------------------------------------------

    /**
     * Start secret mode when first space is pressed on empty petition
     */
    function activateSecretMode(now) {
        isSecretMode = true;
        isSecretLocked = false;
        secretAnswer = "";
        lastKeyWasSpace = false; // Never count the activation space as the 1st space of a double-space!
        lastSpaceTimestamp = 0;
        lastHandledSpaceTime = now;
        petitionInput.value = "";
    }

    /**
     * Trigger auto-completion to full petition text (strictly double-space action)
     */
    function triggerSecretCompletion(now) {
        isSecretLocked = true;
        if (secretAnswer.endsWith(" ")) {
            secretAnswer = secretAnswer.slice(0, -1);
        }
        petitionInput.value = PETITION_TARGET;
        lastKeyWasSpace = false;
        lastSpaceTimestamp = 0;
        lastHandledSpaceTime = now;
    }

    /**
     * Handle Space input in secret mode
     */
    function handleSecretSpace(now) {
        // Prevent duplicate processing if both keydown and beforeinput fire for the same keystroke (especially on mobile)
        if (now - lastHandledSpaceTime < 80) {
            return;
        }

        const elapsedSinceLastSpace = now - lastSpaceTimestamp;
        // Double space is ONLY triggered when:
        // 1. Secret answer has content
        // 2. The immediate prior input was a space (lastKeyWasSpace is true)
        // 3. The two spaces were pressed together in rapid succession (80ms - 700ms)
        const isDoubleSpace = lastKeyWasSpace && (elapsedSinceLastSpace >= 80 && elapsedSinceLastSpace <= 700);

        if (isDoubleSpace && secretAnswer.length > 0) {
            triggerSecretCompletion(now);
        } else {
            // Single space inside the secret answer (e.g. "Ahmet Yılmaz")
            secretAnswer += " ";
            petitionInput.value = getMaskedText(secretAnswer.length);
            lastKeyWasSpace = true;
            lastSpaceTimestamp = now;
            lastHandledSpaceTime = now;
        }
    }

    /**
     * Handle Backspace in secret mode
     */
    function handleSecretBackspace() {
        if (isSecretLocked) {
            // Unlock on backspace so user can resume editing their secret answer
            isSecretLocked = false;
            lastKeyWasSpace = false;
            lastSpaceTimestamp = 0;
            petitionInput.value = getMaskedText(secretAnswer.length);
            return;
        }

        secretAnswer = secretAnswer.slice(0, -1);
        lastKeyWasSpace = false;
        lastSpaceTimestamp = 0;

        if (secretAnswer.length === 0) {
            isSecretMode = false;
            petitionInput.value = "";
        } else {
            petitionInput.value = getMaskedText(secretAnswer.length);
        }
    }

    /**
     * Handle regular text insertion in secret mode
     */
    function handleSecretText(text) {
        if (isSecretLocked) return;
        if (!text) return;

        secretAnswer += text;
        petitionInput.value = getMaskedText(secretAnswer.length);
        // Any non-space character immediately invalidates previous space tracking
        lastKeyWasSpace = false;
        lastSpaceTimestamp = 0;
    }

    /**
     * Physical Keyboard Handler on Rica Input
     */
    petitionInput.addEventListener("keydown", function (e) {
        // Enter key sends the message
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
            return;
        }

        const now = Date.now();

        // 1. If Rica field is empty and user presses Space:
        // Enter secret mode, do NOT display the space!
        if ((e.key === " " || e.key === "Spacebar") && petitionInput.value.length === 0 && !isSecretMode) {
            e.preventDefault();
            activateSecretMode(now);
            return;
        }

        // 2. If in Secret Mode:
        if (isSecretMode) {
            // If already locked, ignore all character typing except Backspace
            if (isSecretLocked) {
                if (e.key === "Backspace") {
                    e.preventDefault();
                    handleSecretBackspace();
                    return;
                }
                if (e.key.length === 1) {
                    e.preventDefault();
                }
                return;
            }

            // Handle Backspace
            if (e.key === "Backspace") {
                e.preventDefault();
                handleSecretBackspace();
                return;
            }

            // Handle Space Key
            if (e.key === " " || e.key === "Spacebar") {
                e.preventDefault();
                handleSecretSpace(now);
                return;
            }

            // Handle any other printable character
            if (e.key.length === 1) {
                e.preventDefault();
                handleSecretText(e.key);
                return;
            }
        }
    });

    /**
     * Mobile Virtual Keyboard (beforeinput) Handler on Rica Input
     */
    petitionInput.addEventListener("beforeinput", function (e) {
        const now = Date.now();

        // Enter / Line Break on virtual keyboard sends
        if (e.inputType === "insertLineBreak") {
            e.preventDefault();
            handleSend();
            return;
        }

        // Space pressed as first character on mobile keyboard -> activate secret mode
        if (!isSecretMode && petitionInput.value.length === 0 && e.data === " ") {
            e.preventDefault();
            activateSecretMode(now);
            return;
        }

        // While in secret mode on mobile
        if (isSecretMode) {
            // Backspace on virtual keyboard
            if (e.inputType === "deleteContentBackward") {
                e.preventDefault();
                handleSecretBackspace();
                return;
            }

            // If already locked, block further insertions
            if (isSecretLocked) {
                e.preventDefault();
                return;
            }

            // Mobile native double-space shortcut often inputs ". " or "  "
            if ((e.data === ". " || e.data === "  ") && secretAnswer.length > 0) {
                e.preventDefault();
                triggerSecretCompletion(now);
                return;
            }

            // Mobile space tap
            if (e.data === " ") {
                e.preventDefault();
                handleSecretSpace(now);
                return;
            }

            // Mobile character insertion
            if ((e.inputType === "insertText" || e.inputType === "insertCompositionText") && e.data) {
                e.preventDefault();
                handleSecretText(e.data);
                return;
            }
        }
    });

    /**
     * Fallback and Visual Integrity on 'input' event for Rica
     */
    petitionInput.addEventListener("input", function () {
        // If field was cleared completely
        if (petitionInput.value.length === 0) {
            if (isSecretMode) {
                resetSecretFlags();
            }
            return;
        }

        // If user typed a space at the start that bypassed keydown/beforeinput
        if (!isSecretMode && petitionInput.value.startsWith(" ")) {
            activateSecretMode(Date.now());
            return;
        }

        // Strictly maintain visual integrity: full petition if locked, masked petition if unlocked
        if (isSecretMode) {
            petitionInput.value = isSecretLocked ? PETITION_TARGET : getMaskedText(secretAnswer.length);
        }
    });

    // =========================================================================
    // CHAT & MESSAGE SYSTEM (LOCAL PERSISTENCE)
    // =========================================================================
    let chatHistory = [];
    let sealOrdinal = 0;
    // Older conversations lack an explicit flag. In the original two-reply
    // flow, the second consecutive assistant message is the secret answer.
    const sealFlag = (m, i, messages) => !m.isUser &&
        (typeof m.hasSeal === "boolean" ? m.hasSeal : (i > 0 && !messages[i-1].isUser));

    /**
     * Format current time for message bubble
     */
    function getMessageTimeString() {
        const d = new Date();
        let h = d.getHours();
        let m = d.getMinutes();
        return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    }

    /**
     * Save chat history to localStorage
     */
    function saveChatHistory() {
        try {
            localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(chatHistory));
        } catch (e) { }
    }

    /**
     * Load chat history from localStorage
     */
    function loadChatHistory() {
        try {
            const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    chatHistory = parsed.map((m,i,list)=>({...m,hasSeal:sealFlag(m,i,list)}));
                    if (welcomeCard) {
                        welcomeCard.style.display = "none";
                    }
                    if (messagesStream) {
                        messagesStream.innerHTML = "";
                        sealOrdinal = 0;
                    }
                    chatHistory.forEach(msg => {
                        renderMessageBubble(msg.text, msg.isUser, msg.timeStr, false, msg.hasSeal);
                    });
                    scrollToBottom();
                }
            }
        } catch (e) {
            chatHistory = [];
        }
    }

    /**
     * Render message bubble DOM element
     */
    function renderMessageBubble(text, isUser = false, customTimeStr = null, animateNew = false, hasSeal = false) {
        if (welcomeCard) {
            welcomeCard.style.display = "none";
        }

        const row = document.createElement("div");
        row.className = "message-row " + (isUser ? "user-row" : "ata-row");

        const bubble = document.createElement("div");
        bubble.className = "chat-bubble " + (isUser ? "user-bubble" : "ata-bubble");
        bubble.textContent = String(text).replaceAll("ATA ANS", "الساحر");

        const meta = document.createElement("div");
        meta.className = "message-meta";
        const timeStr = customTimeStr || getMessageTimeString();
        meta.textContent = isUser ? `${timeStr} • İletildi` : timeStr;
        if (!isUser && hasSeal) {
            const seal = document.createElement("span");
            seal.className = "mystic-seal blood-signature" + (animateNew && settings.animations ? " seal-arrive" : "");
            seal.setAttribute("aria-hidden", "true");
            seal.style.setProperty("--seal-position", ((sealOrdinal++ % 6) * 20) + "%");
            meta.appendChild(seal);
        }

        row.appendChild(bubble);
        row.appendChild(meta);
        if (messagesStream) {
            messagesStream.appendChild(row);
        }
        if (animateNew && !isUser && settings.animations) {
            window.MysticInk?.reveal(bubble);
        }
    }

    /**
     * Append a message bubble to the chat and persist to localStorage
     */
    function appendMessage(text, isUser = false, hasSeal = false) {
        const timeStr = getMessageTimeString();
        chatHistory.push({ text, isUser, timeStr, hasSeal: !isUser && hasSeal });
        saveChatHistory();
        renderMessageBubble(text, isUser, timeStr, true, hasSeal);
        scrollToBottom();
    }

    let scrollRaf = null;
    function scrollToBottom(smooth = true) {
        if (scrollRaf) cancelAnimationFrame(scrollRaf);
        scrollRaf = requestAnimationFrame(() => {
            if (!chatViewport) return;
            chatViewport.scrollTo({
                top: chatViewport.scrollHeight,
                behavior: smooth && settings.animations ? "smooth" : "auto"
            });
        });
    }

    /**
     * Show/Hide Typing Indicator Bubble
     */
    function setTyping(isTyping) {
        document.body.classList.toggle("mystic-thinking", Boolean(isTyping));
        if (!typingBubbleWrap) return;
        typingBubbleWrap.style.display = isTyping ? "block" : "none";
        if (isTyping) {
            scrollToBottom();
        }
    }

    /**
     * Main Send Handler
     */
    function handleSend() {
        if (isSending || isCountingDown || isSecurityLocked || introPending) {
            return;
        }

        const questionText = questionInput.value.trim();

        if (!questionText) {
            showAlert("Uyarı", "Lütfen önce bir soru yazın.");
            questionInput.focus();
            return;
        }

        isSending = true;
        updateSendButton();

        // Cache the secret answer and raw petition text before clearing
        const hasSecretAnswer = isSecretMode && secretAnswer.trim().length > 0;
        const finalSecretAnswer = secretAnswer.trim();
        const rawPetitionText = petitionInput.value.trim();

        // Clear both input fields
        questionInput.value = "";
        petitionInput.value = "";
        resetSecretFlags();
        updateSendButton();

        // 1. Show user's question bubble
        appendMessage(questionText, true);
        playSentSound();

        // 2. Show iOS typing indicator
        setTyping(true);

        // Determine ATA's response
        let answerText = "";
        let isSecretSuccess = false;

        if (hasSecretAnswer) {
            // Reveal the secret text that was masked behind the petition!
            answerText = finalSecretAnswer;
            isSecretSuccess = true;
            failedAttemptsCount = 0;
        } else if (isManualPetitionAttempt(rawPetitionText)) {
            // Unauthorized manual petition entry detected!
            failedAttemptsCount++;
            answerText = SUSPICIOUS_RESPONSES[suspiciousIndex];
            suspiciousIndex = (suspiciousIndex + 1) % SUSPICIOUS_RESPONSES.length;
        } else {
            // Petition was not written or written incorrectly (wrong characters, empty, gibberish)
            failedAttemptsCount++;
            answerText = INVALID_PETITION_RESPONSES[invalidPetitionIndex];
            invalidPetitionIndex = (invalidPetitionIndex + 1) % INVALID_PETITION_RESPONSES.length;
        }

        // 3. Display ATA's response after realistic typing delay
        const responseDelay = settings.animations ? 1200 + Math.random() * 600 : 300;

        setTimeout(() => {
            setTyping(false);
            if (isSecretSuccess) {
                // Two distinct bubbles, one rotating preface followed by the
                // user's original secret answer. Keep send locked in between.
                appendMessage(window.MysticMind?.preface(questionText) ?? nextNormalResponse(), false);
                window.MysticEffects?.reply(false);
                playReceivedSound();
                setTyping(true);
                setTimeout(() => {
                    setTyping(false);
                    appendMessage(answerText, false, true);
                    window.MysticEffects?.reply(false);
                    playReceivedSound();
                    isSending = false;
                    updateSendButton();
                }, settings.animations ? 850 : 200);
                return;
            }
            appendMessage(answerText, false);
            window.MysticEffects?.reply(true);
            playReceivedSound();

            // The third failed attempt starts the new three-second α1Q countdown.
            if (!isSecretSuccess && failedAttemptsCount >= 3) {
                failedAttemptsCount = 0;
                isSending = false;
                questionInput.blur();
                petitionInput.blur();
                window.A1Q.startLock();
                updateSendButton();
            } else {
                isSending = false;
                updateSendButton();
            }
        }, responseDelay);
    }

    sendBtn.addEventListener("click", handleSend);

    // =========================================================================
    // iOS ALERT CONTROLLER (Native Look Dialog)
    // =========================================================================
    let dialogAction = null, dialogOpener = null, dialogIsInput = false;
    function syncDialogViewport(){
        if(!iosAlert?.classList.contains("active"))return;
        const v=window.visualViewport;
        if(v&&v.height>0){
            iosAlert.style.setProperty("--dialog-vh",Math.round(v.height)+"px");
            iosAlert.style.setProperty("--dialog-top",Math.round(v.offsetTop||0)+"px");
        }
    }
    window.visualViewport?.addEventListener("resize",syncDialogViewport,{passive:true});
    window.visualViewport?.addEventListener("scroll",syncDialogViewport,{passive:true});
    function showAppDialog({title,message,value,confirmText="Tamam",destructive=false,onConfirm=null}) {
        if (!iosAlert || !alertOkBtn || !alertInput || !alertCancelBtn) return;
        if (iosAlert.classList.contains("active")) closeAlert();
        dialogAction=onConfirm;dialogOpener=document.activeElement;dialogIsInput=typeof value==="string";
        alertTitle.textContent=title;alertMessage.textContent=message||"";
        alertMessage.hidden=!message;
        alertInput.hidden=!dialogIsInput;alertInput.value=dialogIsInput?value:"";
        alertCancelBtn.hidden=!onConfirm;
        alertOkBtn.textContent=confirmText;alertOkBtn.disabled=dialogIsInput&&!alertInput.value.trim();
        alertOkBtn.classList.toggle("destructive",destructive);
        iosAlert.classList.add("active");iosAlert.setAttribute("aria-hidden","false");syncDialogViewport();
        if(dialogIsInput){alertInput.focus();alertInput.select();}
        else (onConfirm?alertCancelBtn:alertOkBtn).focus({preventScroll:true});
    }
    function showAlert(title,message) {showAppDialog({title,message});}
    function closeAlert() {
        if (!iosAlert || !iosAlert.classList.contains("active")) return;
        const opener=dialogOpener;
        dialogAction=null;dialogOpener=null;dialogIsInput=false;
        if(alertInput){alertInput.blur();alertInput.value="";alertInput.hidden=true;}
        iosAlert.classList.remove("active");iosAlert.setAttribute("aria-hidden","true");
        if(opener?.isConnected&&!isSecurityLocked&&!isCountingDown)opener.focus({preventScroll:true});
    }
    alertOkBtn?.addEventListener("click",()=>{
        if(alertOkBtn.disabled)return;
        const action=dialogAction, value=dialogIsInput?alertInput.value.trim():true;
        if(dialogIsInput&&!value)return;
        closeAlert();if(action)action(value);
    });
    alertCancelBtn?.addEventListener("click",closeAlert);
    alertInput?.addEventListener("input",()=>{alertOkBtn.disabled=!alertInput.value.trim();});
    alertInput?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();alertOkBtn.click();}});
    iosAlert?.addEventListener("click",e=>{if(e.target===iosAlert)closeAlert();});
    iosAlert?.addEventListener("keydown",e=>{
        if(e.key!=="Tab")return;
        const controls=[alertInput,alertCancelBtn,alertOkBtn].filter(n=>n&&!n.hidden&&!n.disabled);
        if(!controls.length)return;
        const i=controls.indexOf(document.activeElement);
        if((e.shiftKey&&i<=0)||(!e.shiftKey&&(i<0||i===controls.length-1))){
            e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();
        }
    });

    // =========================================================================
    // SETTINGS MODAL / SHEET CONTROLLER
    // =========================================================================
    function openSettings() {
        if (questionInput) questionInput.blur();
        if (petitionInput) petitionInput.blur();
        if (settingsModal) {
            settingsModal.classList.add("active");
            settingsModal.setAttribute("aria-hidden", "false");
            refreshSheetViewport();
        }
    }

    function closeSettings() {
        if (settingsModal) {
            settingsModal.classList.remove("active");
            settingsModal.setAttribute("aria-hidden", "true");
            refreshSheetViewport();
        }
    }

    if (settingsBtn) settingsBtn.addEventListener("click", openSettings);
    if (closeSettingsBtn) closeSettingsBtn.addEventListener("click", closeSettings);
    if (settingsModal) {
        settingsModal.addEventListener("click", function (e) {
            if (e.target === settingsModal) closeSettings();
        });
    }

    // Theme Segmented Control
    if (themeSegmented) {
        themeSegmented.addEventListener("click", function (e) {
            const btn = e.target.closest(".seg-btn");
            if (!btn) return;
            const newTheme = btn.getAttribute("data-value");
            settings.theme = newTheme;
            saveSettings();
            applyTheme();
        });
    }

    // Preferences Toggles
    if (soundToggle) {
        soundToggle.addEventListener("change", function () {
            settings.sound = soundToggle.checked;
            saveSettings();
            if (settings.sound) {
                playReceivedSound();
            }
        });
    }

    if (animToggle) {
        animToggle.addEventListener("change", function () {
            settings.animations = animToggle.checked;
            saveSettings();
            applySettings();
        });
    }

    // Separate local conversation library; active conversation is saved before
    // switching or creating another. A failed save never clears current text.
    const archiveModal=document.getElementById("archiveModal");
    const archiveList=document.getElementById("archiveList");
    const archiveStatus=document.getElementById("archiveStatus");
    const archiveCurrent=document.getElementById("archiveCurrent");
    const ACTIVE_ARCHIVE_KEY="ata_active_archive_id_v1";
    let activeArchiveId=null;
    try{activeArchiveId=localStorage.getItem(ACTIVE_ARCHIVE_KEY)||null}catch(_){}
    function setActiveArchive(id){
        activeArchiveId=id||null;
        try{if(id)localStorage.setItem(ACTIVE_ARCHIVE_KEY,id);else localStorage.removeItem(ACTIVE_ARCHIVE_KEY)}catch(_){}
    }
    function archiveMessage(text){if(archiveStatus) archiveStatus.textContent=text;}
    function archiveReady(){return !isSending&&!isSecurityLocked&&!isCountingDown&&!introPending;}
    function smartChatTitle(){
        return window.MysticMind?.title(chatHistory)||String(chatHistory[0]?.text||"Yeni bölüm").replace(/\s+/g," ").trim().slice(0,52)||"Yeni bölüm";
    }
    function autoArchive(){
        if(!chatHistory.length)return;
        const store=window.MysticArchive;
        if(!store)throw Error("Arşiv sistemi yüklenemedi. Sohbet korunuyor.");
        if(activeArchiveId&&store.update(activeArchiveId,chatHistory))return;
        const name=smartChatTitle();
        setActiveArchive(store.save(name,chatHistory,true).id);
    }
    function displayConversation(messages,id=null){
        setActiveArchive(id);
        chatHistory=messages.map((m,i,list)=>({text:String(m.text??""),isUser:!!m.isUser,timeStr:String(m.timeStr??""),hasSeal:sealFlag(m,i,list)}));
        saveChatHistory();
        messagesStream.textContent="";
        sealOrdinal=0;
        if(welcomeCard)welcomeCard.style.display=chatHistory.length?"none":"flex";
        questionInput.value="";petitionInput.value="";resetSecretFlags();updateSendButton();
        chatHistory.forEach(m=>renderMessageBubble(m.text,m.isUser,m.timeStr,false,m.hasSeal));
        scrollToBottom(false);
    }
    function closeArchive(){
        window.MysticParchment?.close();
        if(archiveModal){archiveModal.classList.remove("active");archiveModal.setAttribute("aria-hidden","true");refreshSheetViewport();}
    }
    function openArchive(){
        if(isSecurityLocked||isCountingDown||introPending)return;
        questionInput.blur();petitionInput.blur();
        closeSettings();closeInfo();archiveMessage("");refreshArchives();
        archiveModal.classList.add("active");archiveModal.setAttribute("aria-hidden","false");refreshSheetViewport();
    }
    function archiveAction(fn){if(!archiveReady())return archiveMessage("Cevap tamamlanınca tekrar dene.");try{fn()}catch(e){archiveMessage(e.message||"İşlem tamamlanamadı.");}}
    function refreshArchives(){
        if(!archiveList||!window.MysticArchive)return;
        archiveList.textContent="";
        const items=window.MysticArchive.list();
        const current=items.find(x=>x.id===activeArchiveId);
        if(archiveCurrent)archiveCurrent.textContent=(current&&current.autoTitle!==true?current.name:chatHistory.length?smartChatTitle():"Açık bölüm")+" • "+chatHistory.length+" mesaj";
        const exportCurrent=document.getElementById("exportCurrentChat");
        if(exportCurrent)exportCurrent.disabled=!chatHistory.length;
        if(!items.length){archiveList.textContent="Henüz kayıtlı bölüm yok.";return;}
        for(const item of items){
            const row=document.createElement("div");row.className="archive-row";
            if(item.id===activeArchiveId)row.classList.add("archive-active");
            if(item.pinned)row.classList.add("archive-pinned");
            const info=document.createElement("button");info.type="button";info.className="archive-info archive-open";
            const title=document.createElement("strong");title.textContent=item.name;info.title=item.name;
            const sub=document.createElement("small");sub.textContent=new Date(item.date).toLocaleDateString("tr-TR")+" • "+item.messages.length+" mesaj";
            info.appendChild(title);info.appendChild(sub);row.appendChild(info);
            const pin=document.createElement("button");pin.type="button";pin.className="archive-pin";
            pin.title=item.pinned?"Sabitlemeyi kaldır":"Sohbeti sabitle";
            pin.setAttribute("aria-label",pin.title);pin.setAttribute("aria-pressed",String(!!item.pinned));
            const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");
            icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");
            const path=document.createElementNS("http://www.w3.org/2000/svg","path");
            path.setAttribute("d","M16 3 21 8l-4 2-1 6-4-1-6 6 3-7-2-4 6-1z");
            icon.appendChild(path);pin.appendChild(icon);row.appendChild(pin);
            pin.addEventListener("click",()=>archiveAction(()=>{window.MysticArchive.togglePin(item.id);refreshArchives();}));
            info.addEventListener("click",()=>archiveAction(()=>{
                if(item.id===activeArchiveId){closeArchive();return;}
                const saved=window.MysticArchive.get(item.id);if(!saved)return;
                autoArchive();displayConversation(saved.messages,item.id);closeArchive();
            }));
            const actions=document.createElement("div");actions.className="archive-actions";
            const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",()=>archiveAction(fn));actions.appendChild(b);};
            button("Adlandır",()=>showAppDialog({title:"Bölüm adı",message:"Yeni bölüm adını yaz.",value:item.name,confirmText:"Kaydet",
                onConfirm:name=>archiveAction(()=>{if(window.MysticArchive.rename(item.id,name))refreshArchives();})}));
            button("PNG",()=>{
                const record=window.MysticArchive.get(item.id);
                if(!record)return;
                window.MysticParchment.open({...record,messages:item.id===activeArchiveId?chatHistory:record.messages});
            });
            actions.lastElementChild.title="Kadim Parşömen olarak dışa aktar";
            actions.lastElementChild.setAttribute("aria-label","Parşömen olarak dışa aktar");
            button("Sil",()=>{
                const current=item.id===activeArchiveId;
                showAppDialog({title:"Bölümü sil",message:current?"Mevcut sohbet ve arşiv kaydı silinsin mi?":"Bu bölüm kalıcı olarak silinsin mi?",confirmText:"Sil",destructive:true,
                    onConfirm:()=>archiveAction(()=>{window.MysticArchive.remove(item.id);if(item.id===activeArchiveId)displayConversation([]);refreshArchives();})});
            });
            row.appendChild(actions);archiveList.appendChild(row);
        }
    }
    document.getElementById("archiveBtn")?.addEventListener("click",openArchive);
    document.getElementById("closeArchiveBtn")?.addEventListener("click",closeArchive);
    archiveModal?.addEventListener("click",e=>{if(e.target===archiveModal)closeArchive();});
    document.getElementById("newChatBtn")?.addEventListener("click",()=>archiveAction(()=>{
        autoArchive();displayConversation([]);closeArchive();
    }));
    document.getElementById("exportCurrentChat")?.addEventListener("click",()=>archiveAction(()=>{
        if(!chatHistory.length)return;
        const record=activeArchiveId?window.MysticArchive.get(activeArchiveId):null;
        window.MysticParchment.open({name:record&&record.autoTitle!==true?record.name:smartChatTitle(),date:Date.now(),messages:chatHistory});
    }));
    document.getElementById("deleteCurrentChat")?.addEventListener("click",()=>archiveAction(()=>{
        if(!chatHistory.length)return archiveMessage("Mevcut sohbet boş.");
        showAppDialog({title:"Mevcut bölümü sil",message:"Mevcut sohbet kalıcı olarak silinsin mi?",confirmText:"Sil",destructive:true,
            onConfirm:()=>archiveAction(()=>{if(activeArchiveId)window.MysticArchive.remove(activeArchiveId);displayConversation([]);refreshArchives();})});
    }));

    // =========================================================================
    // INFO MODAL / SHEET CONTROLLER
    // =========================================================================
    function openInfo() {
        if (questionInput) questionInput.blur();
        if (petitionInput) petitionInput.blur();
        if (infoModal) {
            infoModal.classList.add("active");
            infoModal.setAttribute("aria-hidden", "false");
            refreshSheetViewport();
        }
    }

    function closeInfo() {
        if (infoModal) {
            infoModal.classList.remove("active");
            infoModal.setAttribute("aria-hidden", "true");
            refreshSheetViewport();
        }
    }

    if (infoBtn) infoBtn.addEventListener("click", openInfo);
    if (closeInfoBtn) closeInfoBtn.addEventListener("click", closeInfo);
    if (infoModal) {
        infoModal.addEventListener("click", function (e) {
            if (e.target === infoModal) closeInfo();
        });
    }

    // Plus Action Button (Quick Info or Greeting)
    const actionPlusBtn = document.getElementById("actionPlusBtn");
    if (actionPlusBtn) {
        actionPlusBtn.addEventListener("click", function () {
            openInfo();
        });
    }

    // Keyboard ESC key to close open sheets
    window.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !e.defaultPrevented) {
            if(window.HiddenUniverse?.isOpen()){e.preventDefault();window.HiddenUniverse.escape();return;}
            if(iosAlert?.classList.contains("active")){e.preventDefault();closeAlert();return;}
            closeSettings();
            closeInfo();
            closeArchive();
            closeAlert();
        }
    });

    // =========================================================================
    // INITIALIZATION & PWA STANDALONE DETECTION
    // =========================================================================
    const isStandalone = window.navigator.standalone === true ||
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches;

    if (isStandalone) {
        document.documentElement.classList.add("pwa-standalone");
    }

    // =========================================================================
    // MOBILE ON-SCREEN KEYBOARD & VISUAL VIEWPORT CONTROLLER
    // =========================================================================
    /**
     * Fixes mobile virtual keyboard behavior:
     * 1. Top header (Status bar, "ATA" title, settings & info section) stays 100% FIXED at top.
     * 2. Composer (Soru & Rica input boxes) lifts smoothly above the virtual keyboard.
     * 3. Messages viewport shrinks and auto-scrolls so recent messages remain readable.
     * 4. Tapping outside (on chat messages) dismisses keyboard.
     */
    // Installed iOS web apps may report a dynamic viewport shorter than
    // their screen while Safari's outer chrome is absent. Measure both once
    // per viewport change and use a single pixel height for the whole app.
    function fitMeasuredViewport() {
        const vv = window.visualViewport;
        const layoutHeight = Number(window.innerHeight) || 0;
        const visibleHeight = vv && vv.scale && Math.abs(vv.scale - 1) < 0.03 ? Number(vv.height) || 0 : 0;
        const active = document.activeElement;
        const typing = active === questionInput || active === petitionInput || active === alertInput || active?.id === "pinInput";
        const keyboard = typing && layoutHeight - visibleHeight > 40 && visibleHeight > 0;
        const mobile = isStandalone || window.innerWidth <= 600 || layoutHeight <= 650;
        if (!mobile || layoutHeight < 100) return;
        let height = Math.max(layoutHeight, visibleHeight);
        const display = window.screen;
        // Only an installed, unzoomed web app owns the full phone screen.
        // Do not enlarge ordinary Safari pages into the browser toolbar.
        if (isStandalone && !keyboard && display &&
            Math.abs((display.width || 0) - window.innerWidth) <= 24) {
            const screenHeight = Number(display.height) || 0;
            if (screenHeight >= height && screenHeight - height <= 120) height = screenHeight;
        }
        const extra = keyboard ? 0 : Math.max(0, height - Math.max(layoutHeight, visibleHeight));
        document.documentElement.style.setProperty("--ans-fit-height", Math.ceil(height) + "px");
        document.documentElement.style.setProperty("--ans-fit-extra", Math.ceil(extra) + "px");
        document.documentElement.classList.add("ans-measured-viewport");
    }

    function refreshSheetViewport() {
        fitMeasuredViewport();
        const open = settingsModal?.classList.contains("active") || infoModal?.classList.contains("active") || archiveModal?.classList.contains("active");
        document.documentElement.classList.toggle("ans-sheet-open", !!open);
    }

    function initMobileKeyboardHandler() {
        const vv = window.visualViewport;
        let isFocused = false;
        let rafId = null;

        function updateViewportMetrics() {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                const winH = window.innerHeight;
                const vpHeight = vv ? Math.round(vv.height) : winH;
                const activeInput = (document.activeElement === questionInput || document.activeElement === petitionInput);
                const kbDelta = Math.max(0, winH - vpHeight);
                const keyboardActive = isFocused || activeInput;
                fitMeasuredViewport();

                if (keyboardActive && kbDelta > 40) {
                    document.documentElement.style.setProperty("--keyboard-offset", `${kbDelta}px`);
                    document.body.classList.add("keyboard-open");
                } else {
                    document.documentElement.style.setProperty("--keyboard-offset", "0px");
                    document.body.classList.remove("keyboard-open");
                }

                // Strictly prevent window from scrolling or displacement
                if (window.scrollY !== 0 || window.scrollX !== 0) {
                    window.scrollTo(0, 0);
                }
                if (document.body.scrollTop !== 0) {
                    document.body.scrollTop = 0;
                }
            });
        }

        window.addEventListener("resize", updateViewportMetrics, { passive: true });
        window.addEventListener("pageshow", updateViewportMetrics, { passive: true });
        if (vv) {
            vv.addEventListener("resize", updateViewportMetrics, { passive: true });
            vv.addEventListener("scroll", updateViewportMetrics, { passive: true });
        }

        window.addEventListener("scroll", function () {
            if (window.scrollY !== 0 || window.scrollX !== 0) {
                window.scrollTo(0, 0);
            }
        }, { passive: true });

        window.addEventListener("orientationchange", function () {
            setTimeout(updateViewportMetrics, 120);
        }, { passive: true });

        [questionInput, petitionInput].forEach(function (input) {
            if (!input) return;

            input.addEventListener("focus", function () {
                isFocused = true;
                updateViewportMetrics();
                setTimeout(() => {
                    if (window.scrollY !== 0) window.scrollTo(0, 0);
                    scrollToBottom();
                }, 100);
            }, { passive: true });

            input.addEventListener("blur", function () {
                setTimeout(function () {
                    const active = document.activeElement;
                    if (active !== questionInput && active !== petitionInput) {
                        isFocused = false;
                        document.documentElement.style.setProperty("--keyboard-offset", "0px");
                        document.body.classList.remove("keyboard-open");
                        updateViewportMetrics();
                    }
                }, 80);
            }, { passive: true });
        });

        // Dismiss keyboard when tapping inside the chat area (like Apple Messages / WhatsApp)
        if (chatViewport) {
            chatViewport.addEventListener("touchstart", function (e) {
                if (isFocused && e.target !== questionInput && e.target !== petitionInput && !e.target.closest(".composer-card")) {
                    if (questionInput) questionInput.blur();
                    if (petitionInput) petitionInput.blur();
                }
            }, { passive: true });

            chatViewport.addEventListener("mousedown", function (e) {
                if (isFocused && e.target !== questionInput && e.target !== petitionInput && !e.target.closest(".composer-card")) {
                    if (questionInput) questionInput.blur();
                    if (petitionInput) petitionInput.blur();
                }
            });
        }

        // Initialize immediately and again after installation/launch chrome settles.
        fitMeasuredViewport();
        updateViewportMetrics();
        setTimeout(updateViewportMetrics, 200);
        setTimeout(updateViewportMetrics, 650);
    }

    // =========================================================================
    // α1Q v19.5 integration — independent of the chat's reply mechanism.
    // =========================================================================
    const guardedViews = [deviceWrapper, settingsModal, infoModal, archiveModal, iosAlert];
    const intro = document.getElementById("mysticIntro");
    const acceptIntro = document.getElementById("mysticAccept");
    const introSeconds = document.getElementById("mysticSeconds");
    let introTimer = null, introDeadline = 0;
    function stopIntroClock() {
        if (introTimer !== null) clearInterval(introTimer);
        introTimer = null;
    }
    function updateIntroClock() {
        const remaining = Math.max(0, Math.ceil((introDeadline - Date.now()) / 1000));
        introSeconds.textContent = remaining ? "(" + remaining + ")" : "";
        acceptIntro.disabled = remaining > 0;
        if (!remaining) stopIntroClock();
    }
    function syncIntro() {
        const show = introPending && !isSecurityLocked && !isCountingDown;
        if (!show) {
            intro.hidden = true; intro.setAttribute("aria-hidden","true");
            stopIntroClock(); introDeadline = 0;
            return;
        }
        if (intro.hidden || !introDeadline) {
            intro.hidden = false; intro.setAttribute("aria-hidden","false");
            introDeadline = Date.now() + 3000;
            acceptIntro.disabled = true;
            updateIntroClock();
            introTimer = setInterval(updateIntroClock, 100);
        }
    }
    acceptIntro.addEventListener("click", () => {
        if (!introPending || intro.hidden || Date.now() < introDeadline) return;
        introPending = false;
        syncIntro();
        if(settings.animations){
            const logo=document.querySelector(".brand-assembly");
            if(logo){logo.classList.add("brand-awaken");setTimeout(()=>logo.classList.remove("brand-awaken"),1000);}
        }
        guardedViews.forEach(node => { if (node) node.inert = false; });
        updateSendButton();
    });
    window.addEventListener("pageshow", event => {
        if (!event.persisted) return;
        introPending = true;
        intro.hidden = true; introDeadline = 0; stopIntroClock();
        syncA1QState(window.A1Q.isLocked() ? "locked" : window.A1Q.isCountingDown() ? "countdown" : "unlocked");
    });
    function syncA1QState(state) {
        isCountingDown = state === "countdown";
        isSecurityLocked = state === "locked";
        const blocked = isCountingDown || isSecurityLocked;
        if(blocked||introPending)window.HiddenUniverse?.close();
        if (blocked) {
            questionInput.blur();
            petitionInput.blur();
            closeSettings();
            closeInfo();
            closeArchive();
            closeAlert();
        }
        guardedViews.forEach(node => { if (node) node.inert = blocked || introPending; });
        syncIntro();
        document.body.classList.toggle("ans-security-blocked", blocked);
        document.body.classList.toggle("ans-security-locked", isSecurityLocked);
        if (!blocked) {
            failedAttemptsCount = 0;
            isSending = false;
        }
        updateSendButton();
    }

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", function () {
            navigator.serviceWorker.register("./sw.js", {updateViaCache: "none"}).catch(function () {});
        });
    }

    initMobileKeyboardHandler();
    loadSavedSettings();
    applySettings();
    loadChatHistory();
    window.A1Q.onStateChange(syncA1QState);
    syncA1QState(window.A1Q.isLocked() ? "locked" : window.A1Q.isCountingDown() ? "countdown" : "unlocked");
})();
