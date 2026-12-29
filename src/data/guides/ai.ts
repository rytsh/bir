import type { ToolGuide } from "./types.ts";

export const aiGuides: Record<string, ToolGuide> = {
  assistant: {
    title: "AI Assistant in Your Browser – Local LLM Chat and Rewriter",
    intro:
      "Chat with a small AI model that runs on your own device, or use it to rewrite text. Models are downloaded from Hugging Face the first time you use them. A privacy filter model can find and mask personal data. You can also connect an external service such as NVIDIA NIM, Groq, or OpenRouter with your own API key.",
    steps: [
      "Under Runtime, keep “Local browser model”, or choose “Cloud endpoint (external)” and enter an API key.",
      "Choose a model. If WebGPU does not work on your device, change Device to “WASM (CPU)”.",
      "Use the Convert tab to process one text, or the Chat tab for a conversation.",
      "Choose a preset or write your own instructions, then select Process or send your message.",
    ],
    faq: [
      { question: "Can I run an AI chatbot without sending my text to a server?", answer: "Yes, with “Local browser model”. The model files are downloaded from Hugging Face and your text is processed on your device. In cloud mode, your prompt, chat history, images, and API key are sent to the provider you choose." },
      { question: "How do I remove personal data from a text?", answer: "Choose the OpenAI Privacy Filter model, paste the text in the Convert tab, and select “Mask PII”. Detected names and other private data are replaced with labels. Check the result, because a model can miss something." },
      { question: "Why does the model fail to load?", answer: "Usually the device has too little memory or no WebGPU. Try a smaller model such as LFM2.5 350M, the q4 setting, or the WASM device." },
      { question: "Is my API key stored?", answer: "Only if you tick “Remember key in this browser”. It is then saved in this browser's local storage. Do not use that option on a shared computer." },
    ],
  },
  "background-remover": {
    title: "Remove Image Background Online – Transparent PNG",
    intro:
      "Remove the background from a photo and save the person as a transparent PNG. The tool uses MODNet, an AI model made for portraits, so it works best on photos of people. The model is downloaded once from Hugging Face, and the image is processed on your device.",
    steps: [
      "Drop a PNG, JPG, or WebP image on the page.",
      "Leave Device on Auto, or choose WebGPU if your browser supports it.",
      "Select “Remove Background” and wait for the model to load.",
      "Check the result on a transparent, white, or black background, then select “Download Result”.",
    ],
    faq: [
      { question: "Does it work for products, animals, or logos?", answer: "Not reliably. MODNet is trained for people, so it may remove or keep the wrong parts of other pictures." },
      { question: "Does it reduce the image size?", answer: "No. The PNG has the same width and height as the original. The file can be larger than a JPG, because PNG does not lose detail." },
      { question: "Why is the first image slow?", answer: "The browser must download the model first, about 30 to 50 MB. The next images use the model that is already loaded." },
      { question: "Is my photo uploaded?", answer: "No. Only the AI model is downloaded. Your photo is processed in your browser." },
    ],
  },
  embeddings: {
    title: "Semantic Search Online – Local Text Embeddings Tool",
    intro:
      "Search text by meaning instead of exact words. The tool turns each line into an embedding, which is a list of numbers that represents its meaning, and ranks the lines by how close they are to your query. The model runs in your browser after a download from Hugging Face of about 25 to 118 MB.",
    steps: [
      "Choose an embedding model. Use Multilingual E5 Small for languages other than English.",
      "Paste your documents, one per line, and select “Index documents”.",
      "Write a query and select Search.",
      "Set Top K to choose how many results you see, or select “Export JSON” to save the embeddings.",
    ],
    faq: [
      { question: "What is semantic search?", answer: "It finds text with a similar meaning, even when the words differ. For example, “a fast lookup data structure” can find a line about hash tables." },
      { question: "What is a good cosine similarity score?", answer: "There is no fixed limit, because each model spreads its scores differently. Compare scores within one search. A score closer to 1 means a closer meaning." },
      { question: "Can I compare embeddings from different models?", answer: "No. Each model has its own number space. Index the documents again after you change the model." },
      { question: "Are my documents uploaded?", answer: "No. Only the model is downloaded. Your text and embeddings stay in the page's memory and are gone when you close it, unless you export them." },
    ],
  },
  translate: {
    title: "Private Online Translator – AI Translation in Your Browser",
    intro:
      "Translate text between about 100 languages with AI models that run on your own device. The Automatic setting uses a small model for Turkish to English and M2M-100 for other languages. Models are downloaded from Hugging Face only after you allow it, and are kept in the browser cache.",
    steps: [
      "Choose the source and target languages.",
      "Keep the model on Automatic, or choose another one.",
      "Tick the box that allows the model download. The size is shown next to it.",
      "Enter your text and select Translate, or press Ctrl+Enter.",
    ],
    faq: [
      { question: "How large is the download?", answer: "About 110 MB for Turkish to English and about 632 MB for other pairs with M2M-100. The experimental Hy-MT2 model is about 1.1 GB and needs WebGPU." },
      { question: "Is my text sent to a server?", answer: "No, typed text is translated on your device. Voice input is different: it uses the speech recognition of your browser, which may send the audio to the browser maker." },
      { question: "Is it as good as Google Translate?", answer: "Usually not. These models are much smaller, so expect mistakes in long or unusual sentences. The benefit is that your text stays on your device." },
      { question: "Why is Telugu not in the list?", answer: "M2M-100 was not trained on Telugu. It appears when you choose the Hy-MT2 model." },
    ],
  },
  whisper: {
    title: "Whisper Speech to Text – Transcribe Audio in the Browser",
    intro:
      "Turn speech into text with OpenAI's Whisper model, running on your own device. Upload an audio or video file, or record with your microphone. The tool can also translate speech to English and show the time of each segment. The model is downloaded from Hugging Face, from about 75 MB for Tiny to 485 MB for Small.",
    steps: [
      "Choose Whisper Tiny, Base, or Small. Larger models are slower but make fewer mistakes.",
      "Choose the language that is spoken.",
      "Choose Transcribe or “Translate to English”.",
      "Upload a file or record, then select “Transcribe file” or “Transcribe recording”.",
      "Copy the transcript or download it as a text file.",
    ],
    faq: [
      { question: "Why is my transcript in the wrong language?", answer: "The auto setting detects the language from the first 30 seconds, and the detected language is shown above the text. It can be wrong for short or noisy recordings, so choose the language from the list if you know it. Tiny EN understands only English." },
      { question: "Can I make subtitles with it?", answer: "You can see the start and end time of each segment under “Show timestamps”, but there is no SRT export. The download contains only the text." },
      { question: "Which file types can I use?", answer: "Any audio your browser can decode, such as MP3, WAV, or M4A. Many videos work too. If a file fails, convert it to MP3 or WAV first." },
      { question: "Is my audio uploaded?", answer: "No. Only the model is downloaded. Your file or recording is processed in your browser." },
    ],
  },
};
