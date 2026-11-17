export const translations = {
  en: {
    brand: 'Shortify',
    tagline: 'Private AI video clipping for creators',
    heroTitle: 'Turn long videos into viral shorts in seconds',
    heroSubtitle: 'Local-first video intelligence that finds high-engagement moments, reframes to 9:16, generates animated captions, and exports studio-grade clips.',
    
    // Navigation
    navCreate: 'Create Clips',
    navProjects: 'Projects',
    navSettings: 'Settings',
    navHelp: 'Help & Docs',
    localReady: 'Local Engine Active',
    
    // Source Tabs
    tabYouTube: 'YouTube Link',
    tabUpload: 'Local Video File',
    urlPlaceholder: 'Paste YouTube video link (e.g., https://youtube.com/watch?v=...)',
    pasteBtn: 'Paste',
    dragDropTitle: 'Drop your video file here',
    dragDropSubtitle: 'MP4, MOV, MKV, or WEBM up to 2 hours (up to 4 GB recommended)',
    chooseFileBtn: 'Browse Local File',
    
    // Mode
    modeAuto: 'Auto AI Highlights',
    modeAutoDesc: 'AI detects hooks, humor, storytelling, and high engagement spikes',
    modeManual: 'Manual Clipping',
    modeManualDesc: 'Inspect transcript, set exact timestamps, and choose moments',
    
    // Form Labels
    projectName: 'Project Name',
    projectNamePlaceholder: 'e.g., Deep Dive Episode 42 Clips',
    clipCount: 'Number of Clips',
    durationRange: 'Target Duration (30–60s standard)',
    aspectRatio: 'Aspect Ratios',
    contentCategory: 'Content Category',
    spokenLanguage: 'Spoken Language',
    subtitleLanguage: 'Subtitle Language',
    captionStyle: 'Caption Styling',
    youtubeConfirm: 'Confirm video details before processing starts',
    createClipsBtn: 'Create Clips Now',
    
    // Categories
    catEntertainment: 'Entertainment & Funny',
    catEducation: 'Education & How-To',
    catMotivation: 'Motivation & Mindset',
    catPodcast: 'Podcast & Interview',
    catBusiness: 'Business & Finance',
    catStorytelling: 'Storytelling & Vlog',
    catGaming: 'Gaming & Stream',
    catNews: 'News & Commentary',
    catGeneral: 'General / Mixed',
    
    // Caption Styles
    captionBasic: 'Classic Clean Subtitles',
    captionAnimated: 'Animated Karaoke Highlight',
    captionPremium: 'Boxed Bold Accent',
    
    // Processing
    processingTitle: 'Processing Video & Finding Viral Hooks',
    cancelJob: 'Cancel Processing',
    overallProgress: 'Overall Pipeline Progress',
    detailedStages: 'Detailed Processing Pipeline',
    viewLogs: 'View Pipeline Logs',
    hideLogs: 'Hide Logs',
    
    // Stages
    stageSource: '1. Source Validation & Ingestion',
    stageAudio: '2. High-Fidelity Audio Extraction',
    stageTranscription: '3. Local Whisper Speech-to-Text',
    stageMoment: '4. AI Engagement & Hook Detection',
    stageClipSelection: '5. Intelligent Clip Boundary Selection',
    stageReframing: '6. AI Face Tracking & 9:16 Reframing',
    stageSubtitles: '7. Synchronized Word Captions',
    stageRendering: '8. Hardware-Optimized MP4 Export',
    
    // Results
    resultsTitle: 'Generated Clips',
    viralEstimateNotice: 'Scores are algorithmic engagement estimates, not guaranteed viewership predictions.',
    downloadAllZip: 'Download All (.ZIP)',
    openEditor: 'Open in Editor',
    downloadMp4: 'Download MP4',
    aspectAll: 'All Ratios',
    
    // Editor
    editorTitle: 'Shortify Clip Studio',
    backToGallery: 'Back to Clips',
    savingChanges: 'Saving...',
    allSaved: 'All changes saved',
    saveBtn: 'Save',
    exportBtn: 'Export Clip',
    startTime: 'Start Time',
    endTime: 'End Time',
    splitHere: 'Split',
    trimStart: 'Set Start',
    trimEnd: 'Set End',
    reframeControls: 'Reframe & Framing',
    faceTrackingToggle: 'AI Face Tracking (Center Speaker)',
    manualPositionX: 'Horizontal Offset (X)',
    manualPositionY: 'Vertical Offset (Y)',
    zoomLevel: 'Zoom Scale',
    
    // Tabs in editor
    tabCaptions: 'Captions & Text',
    tabMetadata: 'Title & SEO',
    tabAudio: 'Audio & Music',
    tabExport: 'Export Settings',
    
    // Metadata
    viralTitleLabel: 'Generated Viral Title',
    descLabel: 'Social Post Description',
    hashtagsLabel: 'Recommended Hashtags',
    copyAllMeta: 'Copy All to Clipboard',
    
    // Music
    bgMusicLabel: 'Royalty-Free Background Music',
    voiceVolume: 'Speech Volume',
    musicVolume: 'Music Volume',
    
    // Projects
    projectsTitle: 'Project History',
    projectsSubtitle: 'Locally persisted projects, transcripts, and rendered clips.',
    searchProjects: 'Search projects...',
    noProjectsFound: 'No projects found.',
    deleteProject: 'Delete Project',
    deleteConfirm: 'Are you sure you want to permanently delete this project and all its generated files from disk?',
    confirmDeleteBtn: 'Delete Permanently',
    cancelBtn: 'Cancel',
    
    // Settings
    settingsTitle: 'Application & Engine Settings',
    settingsSubtitle: 'Configure local hardware optimization, transcription engines, and optional cloud keys.',
    hardwareStatus: 'Hardware Profile',
    ramNotice: 'Configured for Windows 11 Intel Integrated Graphics (8 GB RAM safe profile).',
    whisperModel: 'Whisper Speech Model',
    whisperTiny: 'Tiny (Fastest, ~500 MB RAM)',
    whisperBase: 'Base (Recommended, ~1 GB RAM)',
    whisperSmall: 'Small (High Accuracy, ~2 GB RAM)',
    ffmpegStatus: 'FFmpeg Core Engine',
    cloudAiHeading: 'Optional Hybrid Cloud AI (Local Privacy First)',
    cloudAiDesc: 'Your videos NEVER leave your machine. If configured, only text transcripts are sent for faster AI scoring or translation.',
    storageHeading: 'Local Storage & Scratch Disk',
    clearCacheBtn: 'Clear Temporary Cache',
    diskFree: 'Free Disk Space',
  },
  hi: {
    brand: 'Shortify',
    tagline: 'क्रिएटर्स के लिए निजी एआई वीडियो क्लिपिंग',
    heroTitle: 'लंबे वीडियो को कुछ ही सेकंड में वायरल शॉर्ट्स में बदलें',
    heroSubtitle: 'लोकल-फर्स्ट वीडियो इंटेलिजेंस जो मुख्य मोमेंट्स ढूंढती है, 9:16 में रीफ्रेम करती है, एनिमेटेड कैप्शंस जोड़ती है और स्टूडियो-क्वालिटी क्लिप्स एक्सपोर्ट करती है।',
    
    // Navigation
    navCreate: 'क्लिप्स बनाएं',
    navProjects: 'प्रोजेक्ट्स',
    navSettings: 'सेटिंग्स',
    navHelp: 'मदद व जानकारी',
    localReady: 'लोकल इंजन सक्रिय',
    
    // Source Tabs
    tabYouTube: 'यूट्यूब लिंक',
    tabUpload: 'लोकल वीडियो फ़ाइल',
    urlPlaceholder: 'यूट्यूब वीडियो लिंक पेस्ट करें (उदा: https://youtube.com/watch?v=...)',
    pasteBtn: 'पेस्ट',
    dragDropTitle: 'अपनी वीडियो फ़ाइल यहाँ ड्रैग करें',
    dragDropSubtitle: 'MP4, MOV, MKV, या WEBM (2 घंटे तक का वीडियो समर्थित)',
    chooseFileBtn: 'फ़ाइल चुनें',
    
    // Mode
    modeAuto: 'ऑटो एआई हाइलाइट्स',
    modeAutoDesc: 'एआई वीडियो के सबसे आकर्षक और मुख्य मोमेंट्स खुद चुनता है',
    modeManual: 'मैन्युअल क्लिपिंग',
    modeManualDesc: 'ट्रांसक्रिप्ट देखकर खुद शुरुआती और अंतिम समय तय करें',
    
    // Form Labels
    projectName: 'प्रोजेक्ट का नाम',
    projectNamePlaceholder: 'उदा: एपिसोड 42 शॉर्ट्स',
    clipCount: 'क्लिप्स की संख्या',
    durationRange: 'लक्षित अवधि (30-60 सेकंड मानक)',
    aspectRatio: 'पहलू अनुपात (Aspect Ratio)',
    contentCategory: 'सामग्री श्रेणी',
    spokenLanguage: 'बोली गई भाषा',
    subtitleLanguage: 'उपशीर्षक भाषा',
    captionStyle: 'कैप्शन शैली',
    youtubeConfirm: 'शुरू करने से पहले वीडियो की पुष्टि करें',
    createClipsBtn: 'अभी क्लिप्स बनाएं',
    
    // Categories
    catEntertainment: 'मनोरंजन व हास्य',
    catEducation: 'शिक्षा व ज्ञान',
    catMotivation: 'प्रेरणा व विचार',
    catPodcast: 'पॉडकास्ट व साक्षात्कार',
    catBusiness: 'व्यापार व वित्त',
    catStorytelling: 'कहानियां व व्लॉग',
    catGaming: 'गेमिंग व लाइव',
    catNews: 'समाचार व विश्लेषण',
    catGeneral: 'सामान्य / मिश्रित',
    
    // Caption Styles
    captionBasic: 'साफ सुथरे क्लासिक सबटाइटल्स',
    captionAnimated: 'एनिमेटेड कराओके हाइलाइट',
    captionPremium: 'प्रीमियम बॉक्स्ड एक्सेंट',
    
    // Processing
    processingTitle: 'वीडियो प्रोसेस हो रहा है और वायरल मोमेंट्स खोजे जा रहे हैं',
    cancelJob: 'प्रोसेसिंग रद्द करें',
    overallProgress: 'कुल प्रगति',
    detailedStages: 'पाइपलाइन के विस्तृत चरण',
    viewLogs: 'लॉग्स देखें',
    hideLogs: 'लॉग्स छिपाएं',
    
    // Stages
    stageSource: '1. स्रोत सत्यापन एवं अंतर्ग्रहण',
    stageAudio: '2. ऑडियो निष्कर्षण',
    stageTranscription: '3. लोकल व्हिस्पर ट्रांसक्रिप्शन',
    stageMoment: '4. एआई हुक एवं मोमेंट पहचान',
    stageClipSelection: '5. सर्वोत्तम क्लिप चयन',
    stageReframing: '6. एआई फेस ट्रैकिंग एवं 9:16 रीफ्रेमिंग',
    stageSubtitles: '7. सिंक्रोनाइज़्ड वर्ड कैप्शंस',
    stageRendering: '8. हार्डवेयर-अनुकूलित MP4 एक्सपोर्ट',
    
    // Results
    resultsTitle: 'तैयार क्लिप्स',
    viralEstimateNotice: 'स्कोर एल्गोरिदमिक अनुमान हैं, वास्तविक व्यूज की गारंटी नहीं।',
    downloadAllZip: 'सभी डाउनलोड करें (.ZIP)',
    openEditor: 'एडिटर में खोलें',
    downloadMp4: 'MP4 डाउनलोड',
    aspectAll: 'सभी अनुपात',
    
    // Editor
    editorTitle: 'शॉर्टिफाई क्लिप स्टूडियो',
    backToGallery: 'क्लिप्स पर वापस जाएं',
    savingChanges: 'सहेज रहा है...',
    allSaved: 'सभी बदलाव सहेजे गए',
    saveBtn: 'सहेजें',
    exportBtn: 'क्लिप एक्सपोर्ट करें',
    startTime: 'शुरुआती समय',
    endTime: 'अंतिम समय',
    splitHere: 'विभाजित करें',
    trimStart: 'शुरू का समय सेट करें',
    trimEnd: 'अंतिम समय सेट करें',
    reframeControls: 'रीफ्रेमिंग नियंत्रण',
    faceTrackingToggle: 'एआई फेस ट्रैकिंग (स्पीकर केंद्र में)',
    manualPositionX: 'क्षैतिज स्थिति (X)',
    manualPositionY: 'ऊर्ध्वाधर स्थिति (Y)',
    zoomLevel: 'ज़ूम स्तर',
    
    // Tabs in editor
    tabCaptions: 'कैप्शन व टेक्स्ट',
    tabMetadata: 'शीर्षक व हैशटैग',
    tabAudio: 'ऑडियो व संगीत',
    tabExport: 'एक्सपोर्ट सेटिंग्स',
    
    // Metadata
    viralTitleLabel: 'वायरल शीर्षक',
    descLabel: 'विवरण',
    hashtagsLabel: 'अनुशंसित हैशटैग',
    copyAllMeta: 'सब क्लिपबोर्ड पर कॉपी करें',
    
    // Music
    bgMusicLabel: 'रॉयल्टी-फ्री बैकग्राउंड संगीत',
    voiceVolume: 'आवाज का वॉल्यूम',
    musicVolume: 'संगीत का वॉल्यूम',
    
    // Projects
    projectsTitle: 'प्रोजेक्ट इतिहास',
    projectsSubtitle: 'कंप्यूटर पर सुरक्षित प्रोजेक्ट्स, ट्रांसक्रिप्ट्स और क्लिप्स।',
    searchProjects: 'प्रोजेक्ट खोजें...',
    noProjectsFound: 'कोई प्रोजेक्ट नहीं मिला।',
    deleteProject: 'प्रोजेक्ट हटाएं',
    deleteConfirm: 'क्या आप वाकई इस प्रोजेक्ट और इसकी सभी फ़ाइलों को स्थायी रूप से हटाना चाहते हैं?',
    confirmDeleteBtn: 'स्थायी रूप से हटाएं',
    cancelBtn: 'रद्द करें',
    
    // Settings
    settingsTitle: 'एप्लिकेशन व इंजन सेटिंग्स',
    settingsSubtitle: 'लोकल हार्डवेयर, ट्रांसक्रिप्शन इंजन और वैकल्पिक क्लाउड सेटिंग्स।',
    hardwareStatus: 'हार्डवेयर प्रोफाइल',
    ramNotice: 'Windows 11 इंटेल ग्राफिक्स (8 GB RAM सुरक्षित मोड) के लिए अनुकूलित।',
    whisperModel: 'व्हिस्पर स्पीच मॉडल',
    whisperTiny: 'Tiny (सबसे तेज, ~500 MB RAM)',
    whisperBase: 'Base (अनुशंसित, ~1 GB RAM)',
    whisperSmall: 'Small (सटीक, ~2 GB RAM)',
    ffmpegStatus: 'FFmpeg कोर इंजन',
    cloudAiHeading: 'वैकल्पिक हाइब्रिड क्लाउड एआई (प्राइवेसी प्रथम)',
    cloudAiDesc: 'आपका वीडियो कंप्यूटर से कभी बाहर नहीं जाता। केवल टेक्स्ट ट्रांसक्रिप्ट भेजी जा सकती है।',
    storageHeading: 'लोकल स्टोरेज',
    clearCacheBtn: 'अस्थायी कैश साफ़ करें',
    diskFree: 'खाली डिस्क स्थान',
  }
};

export type Language = 'en' | 'hi';
