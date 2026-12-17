/**
 * Sadahaq Indian Voice & Accent Microservice Client Engine
 * Provides:
 * 1. Listen to Page with Authentic Indian Voices (Madhur, Swara, Prabhat, Neerja, Punjabi, Haryanvi)
 * 2. Voice Accent Calibration (Acoustic Pitch, Cadence, & Regional Accent Matching)
 * 3. AI Agent Voice Response in Calibrated Accent
 */
(function() {
  if (window.SadahaqVoiceAgent) return;

  const VOICE_API_BASE = "https://sadahaq.org"; // Proxied via Nginx

  window.SadahaqVoiceAgent = {
    activeVoice: localStorage.getItem("sadahaq_user_voice") || "hi-madhur",
    activeAccent: localStorage.getItem("sadahaq_user_accent") || "hindi_standard",
    userId: localStorage.getItem("sadahaq_user_id") || "citizen_" + Math.random().toString(36).substring(2, 9),
    audioEl: null,
    isPlaying: false,
    isRecording: false,
    mediaRecorder: null,
    audioChunks: [],
    catalog: [],

    async init() {
      this.injectStyles();
      this.createAudioElement();
      this.renderFloatingDock();
      await this.loadCatalog();
      await this.syncUserPreference();
    },

    injectStyles() {
      if (document.getElementById("sh-voice-css")) return;
      const link = document.createElement("link");
      link.id = "sh-voice-css";
      link.rel = "stylesheet";
      link.href = "/embed/sadahaq-voice.css";
      document.head.appendChild(link);
    },

    createAudioElement() {
      if (!this.audioEl) {
        this.audioEl = document.createElement("audio");
        this.audioEl.id = "shVoiceAudioEngine";
        document.body.appendChild(this.audioEl);

        this.audioEl.addEventListener("ended", () => {
          this.isPlaying = false;
          this.hideSpeakingBanner();
        });
      }
    },

    async loadCatalog() {
      try {
        const res = await fetch("/api/v1/voices");
        const data = await res.json();
        this.catalog = data.voices || [];
      } catch (e) {
        console.warn("[VoiceAgent] Voice catalog fetch fallback:", e);
      }
    },

    async syncUserPreference() {
      try {
        const res = await fetch("/api/v1/user-voice-preference/" + this.userId);
        const data = await res.json();
        if (data.preferred_voice_id) {
          this.activeVoice = data.preferred_voice_id;
          localStorage.setItem("sadahaq_user_voice", this.activeVoice);
        }
      } catch (e) {}
    },

    renderFloatingDock() {
      if (document.getElementById("shVoiceDock")) return;
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

      const dock = document.createElement("div");
      dock.id = "shVoiceDock";
      dock.className = "sh-voice-dock";
      dock.innerHTML = `
        <button type="button" class="sh-voice-btn" id="shListenBtn" onclick="SadahaqVoiceAgent.listenToPage()" title="Listen to Page Content">
          <span style="font-size:15px;">🔊</span>
          <span id="shListenText">${isHi ? "पेज सुनें" : "Listen to Page"}</span>
        </button>
        <button type="button" class="sh-voice-btn sh-voice-mic-pulse" id="shVoiceModalBtn" onclick="SadahaqVoiceAgent.openCalibrationModal()" title="Calibrate Voice Accent & AI Voice Assistant">
          <span style="font-size:15px;">🎙️</span>
          <span>${isHi ? "आवाज कैलिब्रेशन" : "Voice AI Accent"}</span>
        </button>
      `;
      document.body.appendChild(dock);
    },

    extractPageText() {
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");
      // Find main container or clean body clone
      const contentEl = document.querySelector("main") || document.querySelector("article") || document.body;
      const clone = contentEl.cloneNode(true);

      // Remove script, style, nav, footer, audio elements, buttons
      const toRemove = clone.querySelectorAll("script, style, nav, footer, header, audio, video, svg, .sh-voice-dock, .ytm-root-wrapper, button, input");
      toRemove.forEach(el => el.remove());

      let text = clone.innerText || clone.textContent || "";
      text = text.replace(/\\s+/g, " ").trim();
      if (!text || text.length < 20) {
        text = isHi ? "साद्दाहक मंच पर आपका स्वागत है। यह हरियाणा के नागरिकों के लिए पारदर्शी सरकारी व जन सेवा पोर्टल है।" :
                      "Welcome to Sada Haq platform. Transparent citizen rights, government schemes, and fair services for every citizen in Haryana.";
      }
      // Truncate to first 450 words
      const words = text.split(" ");
      if (words.length > 450) {
        text = words.slice(0, 450).join(" ") + "...";
      }
      return text;
    },

    async listenToPage() {
      if (this.isPlaying) {
        this.stopSpeaking();
        return;
      }

      const text = this.extractPageText();
      const listenBtn = document.getElementById("shListenBtn");
      const listenText = document.getElementById("shListenText");
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

      if (listenBtn) listenBtn.classList.add("active");
      if (listenText) listenText.textContent = isHi ? "ऑडियो तैयार हो रहा है..." : "Synthesizing...";
      this.showSpeakingBanner(isHi ? "तैयार हो रहा है (मधुर आवाज)..." : "Synthesizing Indian Voice (Madhur)...");

      try {
        const res = await fetch("/api/v1/tts/synthesize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: text,
            voice_id: this.activeVoice,
            user_id: this.userId
          })
        });
        const data = await res.json();
        if (data.status === "success" && data.audio_url) {
          this.playAudio(data.audio_url, data.voice_name);
        } else {
          alert("Unable to synthesize audio. Please try again.");
          this.stopSpeaking();
        }
      } catch (err) {
        console.error("[VoiceAgent] Synthesis error:", err);
        this.stopSpeaking();
      }
    },

    playAudio(audioUrl, voiceName) {
      if (!this.audioEl) this.createAudioElement();
      this.audioEl.src = audioUrl;
      this.audioEl.play().then(() => {
        this.isPlaying = true;
        this.showSpeakingBanner(voiceName);
        const listenText = document.getElementById("shListenText");
        const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");
        if (listenText) listenText.textContent = isHi ? "रोकें (Stop)" : "Stop";
      }).catch(e => {
        console.warn("[VoiceAgent] Audio playback failed:", e);
        this.stopSpeaking();
      });
    },

    showSpeakingBanner(voiceName) {
      this.hideSpeakingBanner();
      const banner = document.createElement("div");
      banner.id = "shSpeakingBanner";
      banner.className = "sh-speaking-banner";
      banner.innerHTML = `
        <div class="sh-speaking-bars">
          <span></span><span></span><span></span><span></span>
        </div>
        <span style="font-weight:700; font-size:13px;">🎙️ ${voiceName || "Indian Voice"}</span>
        <button type="button" onclick="SadahaqVoiceAgent.stopSpeaking()" style="background:#C85A32; border:none; color:#FFF8F0; padding:4px 10px; border-radius:12px; font-size:11px; font-weight:700; cursor:pointer;">Stop ✕</button>
      `;
      document.body.appendChild(banner);
    },

    hideSpeakingBanner() {
      const banner = document.getElementById("shSpeakingBanner");
      if (banner) banner.remove();
    },

    stopSpeaking() {
      if (this.audioEl) {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      }
      this.isPlaying = false;
      this.hideSpeakingBanner();
      const listenBtn = document.getElementById("shListenBtn");
      const listenText = document.getElementById("shListenText");
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");
      if (listenBtn) listenBtn.classList.remove("active");
      if (listenText) listenText.textContent = isHi ? "पेज सुनें" : "Listen to Page";
    },

    openCalibrationModal() {
      if (document.getElementById("shVoiceModal")) return;
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

      const promptText = isHi ?
        "साद्दाहक हरियाणा के प्रत्येक नागरिक को पारदर्शिता, कानूनी अधिकार और सही दाम दिलाता है।" :
        "Sada Haq brings full transparency, legal rights, and fair prices for every citizen of Haryana.";

      const modal = document.createElement("div");
      modal.id = "shVoiceModal";
      modal.className = "sh-voice-modal-overlay";
      modal.innerHTML = `
        <div class="sh-voice-modal-card">
          <button type="button" class="sh-modal-close-btn" onclick="SadahaqVoiceAgent.closeModal()">✕</button>
          
          <h2 class="sh-modal-title">🎙️ ${isHi ? "आवाज व एक्सेंट कैलिब्रेशन" : "Indian Voice & Accent Calibration"}</h2>
          <p class="sh-modal-subtitle">${isHi ? "अपनी स्वाभाविक आवाज में बोलकर एक्सेंट कैलिब्रेट करें। AI उत्तर और पेज ऑडियो उसी एक्सेंट में सुनाई देंगे।" : "Speak the sentence aloud to calibrate your regional accent. AI responses and page audio will adapt to your authentic tone."}</p>

          <!-- Calibration Prompt Box -->
          <div class="sh-calib-box">
            <span style="font-size:12px; font-weight:800; color:#C85A32; text-transform:uppercase; letter-spacing:0.5px;">${isHi ? "दिए गए वाक्य को बोलें" : "Step 1: Read Displayed Sentence"}</span>
            <div class="sh-calib-prompt-text" id="shPromptText">"${promptText}"</div>
            
            <button type="button" class="sh-calib-rec-btn" id="shRecBtn" onclick="SadahaqVoiceAgent.toggleRecording()">
              <span id="shRecIcon">🎙️</span>
              <span id="shRecLabel">${isHi ? "बोलने के लिए दबाएं" : "Tap & Speak to Calibrate"}</span>
            </button>
            <div id="shRecStatus" style="font-size:12px; color:#5C4033; margin-top:10px;"></div>
          </div>

          <!-- Calibration Result Card -->
          <div id="shCalibResult" style="display:none;" class="sh-result-card"></div>

          <!-- Voice Catalog Grid -->
          <div style="margin-top:20px;">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <span style="font-size:14px; font-weight:800; color:#2C1810;">${isHi ? "उपलब्ध भारतीय आवाजें" : "All Available Indian Voices"}</span>
              <span style="font-size:12px; color:#5C4033;">Active: <strong>${this.activeVoice}</strong></span>
            </div>
            <div class="sh-voices-grid" id="shVoicesGrid"></div>
          </div>

          <!-- Quick AI Response Test -->
          <div style="margin-top:20px; padding:14px; background:#FFF8F0; border-radius:14px; border:1px solid #F5EDE0;">
            <span style="font-size:13px; font-weight:800; color:#2C1810;">${isHi ? "AI उत्तर टेस्ट करें" : "Test AI Voice Response"}</span>
            <div style="display:flex; gap:8px; margin-top:8px;">
              <input type="text" id="shAiTestInput" value="${isHi ? "रोहतक में आरटीआई कैसे लगाएं?" : "How do I file RTI in Rohtak?"}" style="flex:1; padding:8px 12px; border-radius:8px; border:1px solid #D4AF37; font-size:13px; background:#FFFDF9; color:#2C1810;" />
              <button type="button" id="shAiTestBtn" onclick="SadahaqVoiceAgent.testAiResponse()" style="background:#2C1810; color:#FFF8F0; border:1px solid #D4AF37; padding:8px 14px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer;">${isHi ? "सुनें ➔" : "Speak ➔"}</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      this.renderVoiceGrid();
    },

    closeModal() {
      const modal = document.getElementById("shVoiceModal");
      if (modal) modal.remove();
    },

    renderVoiceGrid() {
      const grid = document.getElementById("shVoicesGrid");
      if (!grid) return;
      let html = "";
      this.catalog.forEach(v => {
        const isSel = v.id === this.activeVoice;
        html += `
          <div class="sh-voice-card ${isSel ? 'selected' : ''}" onclick="SadahaqVoiceAgent.selectVoice('${v.id}')">
            <div class="sh-vc-name">${v.gender === 'male' ? '👨' : '👩'} ${v.name}</div>
            <div class="sh-vc-desc">${v.description}</div>
            <button type="button" class="sh-vc-play-btn" onclick="event.stopPropagation(); SadahaqVoiceAgent.playSample('${v.sample_url}', '${v.name}')">
              ▶ Preview Sample
            </button>
          </div>
        `;
      });
      grid.innerHTML = html;
    },

    selectVoice(voiceId) {
      this.activeVoice = voiceId;
      localStorage.setItem("sadahaq_user_voice", voiceId);
      this.renderVoiceGrid();

      // Save to backend
      fetch("/api/v1/user-voice-preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: this.userId, voice_id: voiceId })
      }).catch(() => {});
    },

    playSample(url, name) {
      if (!url) return;
      this.playAudio(url, name);
    },

    async toggleRecording() {
      if (this.isRecording) {
        this.stopRecording();
      } else {
        await this.startRecording();
      }
    },

    async startRecording() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.audioChunks = [];
        this.mediaRecorder = new MediaRecorder(stream);

        this.mediaRecorder.ondataavailable = e => {
          if (e.data.size > 0) this.audioChunks.push(e.data);
        };

        this.mediaRecorder.onstop = () => {
          const audioBlob = new Blob(this.audioChunks, { type: "audio/webm" });
          this.uploadAndAnalyzeAudio(audioBlob);
          stream.getTracks().forEach(t => t.stop());
        };

        this.mediaRecorder.start();
        this.isRecording = true;

        const btn = document.getElementById("shRecBtn");
        const lbl = document.getElementById("shRecLabel");
        const status = document.getElementById("shRecStatus");
        const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

        if (btn) btn.classList.add("recording");
        if (lbl) lbl.textContent = isHi ? "रिकॉर्डिंग जारी है... (रोकने के लिए टैप करें)" : "Listening... (Tap to Stop & Analyze)";
        if (status) status.textContent = isHi ? "बोलें, विश्लेषण स्वचालित रूप से होगा..." : "Speak naturally into your microphone...";
      } catch (err) {
        console.error("[VoiceAgent] Mic access error:", err);
        alert("Microphone access permission is required for voice accent calibration.");
      }
    },

    stopRecording() {
      if (this.mediaRecorder && this.isRecording) {
        this.mediaRecorder.stop();
        this.isRecording = false;

        const btn = document.getElementById("shRecBtn");
        const lbl = document.getElementById("shRecLabel");
        const status = document.getElementById("shRecStatus");
        const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

        if (btn) btn.classList.remove("recording");
        if (lbl) lbl.textContent = isHi ? "विश्लेषण हो रहा है..." : "Analyzing Accent...";
        if (status) status.textContent = isHi ? "पिच और एक्सेंट का मिलान किया जा रहा है..." : "Extracting pitch and matching regional accent...";
      }
    },

    async uploadAndAnalyzeAudio(audioBlob) {
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");
      const formData = new FormData();
      formData.append("audio_file", audioBlob, "user_voice_sample.webm");
      formData.append("user_id", this.userId);
      formData.append("preferred_lang", isHi ? "hi" : "en");

      try {
        const res = await fetch("/api/v1/voice-accent/analyze", {
          method: "POST",
          body: formData
        });
        const data = await res.json();
        if (data.status === "success") {
          this.activeVoice = data.matched_voice.voice_id;
          localStorage.setItem("sadahaq_user_voice", this.activeVoice);
          localStorage.setItem("sadahaq_user_accent", data.detected_accent);

          const resultCard = document.getElementById("shCalibResult");
          if (resultCard) {
            resultCard.style.display = "block";
            resultCard.innerHTML = `
              <span class="sh-badge-tag">✓ Accent Matched (${Math.round(data.accent_confidence * 100)}% Match)</span>
              <div style="font-size:16px; font-weight:800; color:#197D09; margin-bottom:4px;">
                ${data.detected_accent_label} • ${data.detected_gender.toUpperCase()}
              </div>
              <div style="font-size:13px; color:#2C1810; margin-bottom:8px;">
                Calibrated Voice: <strong>${data.matched_voice.voice_name}</strong> (Pitch: ${data.detected_pitch_hz} Hz)
              </div>
              <p style="font-size:12px; color:#5C4033; margin:0 0 10px 0;">${data.calibration_message}</p>
              <button type="button" class="sh-voice-btn" onclick="SadahaqVoiceAgent.playSample('${data.matched_voice.sample_url}', '${data.matched_voice.voice_name}')">
                ▶ Hear Your Matched Voice
              </button>
            `;
          }
          this.renderVoiceGrid();

          const lbl = document.getElementById("shRecLabel");
          const status = document.getElementById("shRecStatus");
          if (lbl) lbl.textContent = isHi ? "सफलतापूर्वक कैलिब्रेट हुआ!" : "Calibrated Successfully!";
          if (status) status.textContent = "";
        }
      } catch (err) {
        console.error("[VoiceAgent] Accent analysis failed:", err);
      }
    },

    async testAiResponse() {
      const input = document.getElementById("shAiTestInput");
      const text = input ? input.value : "Sada Haq citizen voice response.";
      const isHi = (document.documentElement.lang === "hi") || (localStorage.getItem("preferredLanguage") === "hin");

      const aiReply = isHi ?
        `साद्दाहक एआई उत्तर: आपके प्रश्न "${text}" के लिए, रोहतक तहसील में आरटीआई ऑनलाइन व ऑफलाइन दोनों माध्यमों से दर्ज की जा सकती है।` :
        `Sada Haq AI Response: Regarding "${text}", citizen applications can be submitted online with zero fees or offline at the local secretariat.`;

      try {
        const res = await fetch("/api/v1/tts/synthesize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: aiReply,
            voice_id: this.activeVoice,
            user_id: this.userId
          })
        });
        const data = await res.json();
        if (data.status === "success" && data.audio_url) {
          this.playAudio(data.audio_url, data.voice_name);
        }
      } catch (e) {
        console.error("[VoiceAgent] AI test synthesis error:", e);
      }
    }
  };

  // Auto-initialize when DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => SadahaqVoiceAgent.init());
  } else {
    SadahaqVoiceAgent.init();
  }
})();
