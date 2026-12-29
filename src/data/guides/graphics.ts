import { privacyAnswer, type ToolGuide } from "./types.ts";

export const graphicsGuides: Record<string, ToolGuide> = {
  "color-picker": {
    title: "Color Picker – Convert HEX, RGB, HSL, and OKLCH Online",
    intro:
      "Color Picker shows one color in many formats at once: HEX, RGB, OKLCH, HSL, HSV, CMYK, HWB, OKLAB, LAB, LCH, XYZ, and LUV. You can type a value, use the color field, or pick a color from your screen in browsers that support it. Transparency is supported, and you can save colors for later. The Palette tab has 12 ready-made palettes to copy.",
    steps: [
      "On the Picker tab, click the color preview, or type a HEX, RGB, or OKLCH value.",
      "Set transparency with the A slider if you need it.",
      "Open More Formats to see HSL, HSV, CMYK, LAB, and the others.",
      "Click Copy next to the format you want.",
      "Click the plus button to save the color. Ctrl+Click a saved color to delete it.",
    ],
    faq: [
      {
        question: "How do I convert HEX to RGB?",
        answer:
          "Each pair of hex digits is one channel from 0 to 255. For example, #FF8000 is rgb(255, 128, 0). Type the HEX value into the tool and the RGB field updates by itself. Short forms such as #F80 also work.",
      },
      {
        question: "How do I pick a color from my screen?",
        answer:
          "Click the eyedropper button and then click any point on the screen. The button appears only in browsers with the EyeDropper API, such as desktop Chrome and Edge.",
      },
      {
        question: "Why does an OKLCH color change when I enter it?",
        answer:
          "OKLCH can describe colors that do not exist in sRGB. When that happens, the tool shows the closest sRGB color and tells you about it.",
      },
      {
        question: "Are my colors uploaded?",
        answer: "No. All conversions run in your browser, and saved colors are kept in this browser's local storage.",
      },
    ],
  },
  "contrast-checker": {
    title: "Color Contrast Checker – Test WCAG AA and AAA Ratios",
    intro:
      "Contrast Checker calculates the contrast ratio between a text color and a background color. It shows whether the pair passes WCAG AA and AAA for normal and large text, with a live preview of text, a button, and a link. You can copy the two colors as CSS.",
    steps: [
      "Set the Foreground (Text) color with the picker or a six-digit HEX value.",
      "Set the Background color the same way. Swap Colors exchanges the two.",
      "Read the contrast ratio and the WCAG AA and AAA results.",
      "Change the sample text to check your own words in the preview, then copy the CSS.",
    ],
    faq: [
      {
        question: "What contrast ratio do I need for WCAG?",
        answer:
          "Level AA needs at least 4.5:1 for normal text and 3:1 for large text. Level AAA needs 7:1 for normal text and 4.5:1 for large text.",
      },
      {
        question: "What counts as large text in WCAG?",
        answer:
          "Text of at least 18 point (about 24px), or bold text of at least 14 point (about 18.7px), counts as large text.",
      },
      {
        question: "Does WCAG contrast apply to buttons and icons?",
        answer:
          "Yes. WCAG 2.1 asks for at least 3:1 between the parts needed to recognize a control or graphic and the colors next to them. Text inside a button follows the text rules.",
      },
      { question: "Are my colors uploaded?", answer: privacyAnswer },
    ],
  },
  "css-pattern-generator": {
    title: "CSS Pattern Generator – Stripes, Dots, Grids, Checkers",
    intro:
      "CSS Pattern creates repeating backgrounds without image files to host. Choose stripes, checkerboard, grid, dots, zigzag, noise, isometric, or draw your own pixel art tile up to 16 by 16. You can change colors, size, thickness, opacity, and angle, use up to 3 layers, and turn on a scrolling animation. The CSS code is shown next to a live preview.",
    steps: [
      "Choose a pattern type or start from a preset.",
      "Set the Primary, Secondary, and Background colors. Not every pattern uses all three.",
      "Adjust Pattern Size, Thickness, and Angle where the pattern uses them.",
      "Turn on Animation or add a layer if you need it.",
      "Copy the CSS, or edit it in the code box and watch the preview. Reset returns to the generated code.",
    ],
    faq: [
      {
        question: "How do I make a striped background in CSS?",
        answer:
          "Use repeating-linear-gradient with hard color stops, for example: repeating-linear-gradient(45deg, #3b82f6 0 10px, #fff 10px 20px). Choose Stripes in the tool to build this with sliders.",
      },
      {
        question: "Why can I not see my second layer?",
        answer:
          "The newest layer is on top and hides the layers below it when its opacity is 100%. Select that layer and lower Opacity.",
      },
      {
        question: "Why does my animated background not move on my site?",
        answer:
          "Copy the whole code, including the @keyframes block above the .container rule, and keep that block at the top level of your stylesheet. Also check that your element has the container class.",
      },
      { question: "Is my design uploaded?", answer: privacyAnswer },
    ],
  },
  "favicon-generator": {
    title: "Favicon Generator – Make ICO, PNG, and SVG Icons",
    intro:
      "Favicon Generator turns an icon into a favicon. Pick an icon from Lucide or Simple Icons, or add your own SVG, then set the colors, shape, and size. Export a PNG from 16 to 512 pixels, an ICO file, an SVG, or a ZIP with everything. While you edit, the tab icon of this page changes too, so you can see the result at real size.",
    steps: [
      "Search the Lucide or Simple Icons tab, or open Custom SVG to upload or paste an SVG.",
      "Set the icon color and background color, or make the background transparent.",
      "Choose a shape and adjust the icon size.",
      "Click Download All (ZIP), or download only the PNG, ICO, or SVG.",
      "Put the files in the root of your site and add the HTML from usage.html or Copy HTML.",
    ],
    faq: [
      {
        question: "What size should a favicon be?",
        answer:
          "Browser tabs use small sizes such as 16x16 and 32x32. An ICO with 16, 32, and 48 pixels plus an SVG covers most browsers. Web app manifests normally use 192x192 and 512x512 PNG files.",
      },
      {
        question: "Do I still need a favicon.ico file?",
        answer:
          "It is a safe fallback. Browsers and other programs often request /favicon.ico when a page does not name an icon. Modern browsers can also use PNG, and many support SVG.",
      },
      {
        question: "Can I convert a PNG or JPG to a favicon here?",
        answer: "No. The Custom SVG tab accepts SVG files and SVG markup only.",
      },
      {
        question: "Is my SVG uploaded?",
        answer:
          "No. Icons are drawn and exported in your browser. Custom SVG icons are saved in this browser's local storage until you remove them.",
      },
    ],
  },
  "gradient-generator": {
    title: "CSS Gradient Generator – Linear and Radial Gradients",
    intro:
      "Gradient Generator builds a CSS linear or radial gradient with a live preview. Set the angle, or the shape and center of a radial gradient, and add as many color stops as you need. Copy the full background rule or only the gradient value.",
    steps: [
      "Choose Linear or Radial, or start from a preset.",
      "For a linear gradient, set the angle. For a radial one, set the shape and the X and Y position.",
      "Edit the color stops and their positions. Use + Add Stop for more colors.",
      "Copy the CSS Code or the Gradient Value.",
    ],
    faq: [
      {
        question: "Which way does the angle go in a CSS linear gradient?",
        answer:
          "0deg goes from bottom to top, and the angle turns clockwise. So 90deg goes left to right, and 180deg goes top to bottom, which is the CSS default.",
      },
      {
        question: "How do I make a gradient with a transparent color?",
        answer:
          "Type an eight-digit HEX value in the text field of a color stop, for example #3b82f600 for fully transparent blue. The last two digits are the opacity.",
      },
      {
        question: "Can I use a CSS gradient on text?",
        answer:
          "Yes. Set the gradient as the background of the text, then add background-clip: text and color: transparent. Adding -webkit-background-clip: text helps older browsers.",
      },
      { question: "Is anything uploaded?", answer: privacyAnswer },
    ],
  },
  "image-compressor": {
    title: "Image Compressor – Reduce JPEG, PNG, and WebP File Size",
    intro:
      "Image Compressor makes an image smaller by saving it again with a lower quality, a smaller size, or a different format. Open a JPEG, PNG, or WebP file and export it as JPEG, PNG, or WebP. The tool shows the original and compressed versions with their file sizes. It works on one image at a time.",
    steps: [
      "Drop an image or click to select one.",
      "Choose the output format and set the quality, or use a preset.",
      "Lower the maximum width or height to shrink the image. The proportions stay the same.",
      "Click Compress Image, compare the result, and click Download.",
    ],
    faq: [
      {
        question: "Why is my PNG not getting smaller?",
        answer:
          "PNG is lossless, so the quality slider does not change it. Reduce the dimensions, or choose WebP, which often gives smaller files and can keep transparency.",
      },
      {
        question: "What is the best quality for JPEG compression?",
        answer:
          "Around 80% is a good start for photos on the web. Lower it step by step and look at edges and smooth areas such as sky, where damage shows first.",
      },
      {
        question: "Does compressing an image remove EXIF data?",
        answer:
          "Yes, here it does. The image is drawn again and saved as a new file, so camera data and GPS location are not copied. Keep your original if you need them.",
      },
      { question: "Are my images uploaded?", answer: privacyAnswer },
    ],
  },
  "image-metadata": {
    title: "EXIF Viewer and Remover – See and Strip Photo Metadata",
    intro:
      "Image Metadata shows the hidden data in a JPEG, PNG, WebP, or GIF file, such as camera model, date, exposure settings, and GPS location. It can also save a clean copy without that data. If the photo has GPS coordinates, the tool shows them on a map.",
    steps: [
      "Drop an image or click Browse Files.",
      "Read the metadata, grouped by category, and check for GPS data.",
      "Click Copy All to copy the list.",
      "Click Remove Metadata & Download to save a clean copy.",
    ],
    faq: [
      {
        question: "How do I remove the location from a photo?",
        answer:
          "Open the photo and click Remove Metadata & Download. The image is drawn again and saved without EXIF data, including GPS. Open the new file in the tool to check it.",
      },
      {
        question: "Does removing metadata change image quality?",
        answer:
          "A PNG is saved again without loss. JPEG and WebP keep their format at 95% quality, so there is a small loss. Other formats, such as GIF, become PNG, and an animated file keeps only one frame.",
      },
      {
        question: "Why does my photo have no EXIF data?",
        answer:
          "Many social networks and messaging apps remove it when you send a photo, and screenshots usually have no camera data. The original file from the camera is the best source.",
      },
      {
        question: "Is my photo uploaded?",
        answer:
          "No, the image stays in your browser. If it has GPS coordinates, the map is loaded from OpenStreetMap, so those coordinates are sent to openstreetmap.org.",
      },
    ],
  },
  "image-resizer": {
    title: "Image Resizer – Resize, Crop, and Rotate Images Online",
    intro:
      "Image Resizer changes the size of an image and has basic editing tools. You can crop, rotate, flip, add text or drawings, cover areas with blur or glass, and combine several images in layers. Export as PNG, JPEG, or WebP up to 10,000 by 10,000 pixels, with an estimate of the file size.",
    steps: [
      "Click Open image, drop an image, or paste one.",
      "Enter a width or height, use a percentage, or choose from Common sizes.",
      "Use Crop, Text, Pen, Highlighter, Blur, or Glass if you need them.",
      "Choose the format, background, and quality under Export.",
      "Click Download, or Copy to put a PNG on the clipboard.",
    ],
    faq: [
      {
        question: "How do I resize an image without stretching it?",
        answer:
          "Keep the proportions locked with the link button between Width and Height. The other side is then calculated for you. Common sizes fill the new shape and cut off what does not fit.",
      },
      {
        question: "Can I make an image larger without losing quality?",
        answer:
          "Not fully. Enlarging adds pixels but no new detail, so the result looks softer. Start from the largest original you have.",
      },
      {
        question: "What does Change only the canvas do?",
        answer:
          "It changes the area around the image and leaves the image at its current size. Use it to add space around a picture or to trim the edges.",
      },
      { question: "Are my images uploaded?", answer: privacyAnswer },
    ],
  },
  "image-base64": {
    title: "Image to Base64 Converter – Encode and Decode Data URIs",
    intro:
      "Image to Base64 turns an image into a Base64 data URI that you can place directly in HTML, CSS, or JSON. It also works the other way: paste a Base64 string or data URI to see the image and download it. The tool shows the image dimensions and type.",
    steps: [
      "On Encode Image, drop an image or click to select one.",
      "Click Copy to copy the full data URI.",
      "To go back, open Decode Base64 and paste a Base64 string or data URI.",
      "Click Decode, check the image, and click Download Image.",
    ],
    faq: [
      {
        question: "How do I use a Base64 image in HTML or CSS?",
        answer:
          "In HTML, use the data URI as the source: <img src=\"data:image/png;base64,...\">. In CSS, use background-image: url(\"data:image/png;base64,...\").",
      },
      {
        question: "Is Base64 bigger than the original image?",
        answer:
          "Yes, by about 33%. It suits small icons. Larger images are better as normal files, because the browser can cache them separately.",
      },
      {
        question: "Can I decode Base64 without the data:image prefix?",
        answer:
          "Yes. The tool adds a PNG prefix when none is present, and browsers can usually still show other common image types. The downloaded file is always named decoded-image.png, so rename it if the data is another format.",
      },
      { question: "Is my image uploaded?", answer: privacyAnswer },
    ],
  },
  "media-viewer": {
    title: "Online Media Player – Video, Audio, Images, SRT Subtitles",
    intro:
      "Media Viewer opens images, videos, and audio in the browser. Videos have speed control from 0.25x to 2x, frame stepping, screenshots, looping, picture-in-picture, and SRT or VTT subtitles with adjustable timing and style. Images can be zoomed and moved.",
    steps: [
      "Drop a file, paste one, click Browse Files, or enter a media URL and click Load.",
      "Use the controls to play, seek, change the speed, or go fullscreen.",
      "For a video, open the Subtitles settings and choose an SRT or VTT file.",
      "If subtitles are early or late, change Time Offset. Open Keyboard Shortcuts to see the keys.",
    ],
    faq: [
      {
        question: "Why does my MKV or AVI file not play?",
        answer:
          "The browser does the decoding, so it must support the video and audio codecs inside the file. MP4 with H.264 and AAC, or WebM, works in most browsers. Convert other files first.",
      },
      {
        question: "How do I fix subtitles that are out of sync?",
        answer:
          "If they are off by the same amount all the time, use Time Offset. If the gap grows during the video, change Speed Factor, because the subtitles were made for a different frame rate.",
      },
      {
        question: "Why does a video URL not load?",
        answer:
          "The link must point to the media file, not to a web page such as YouTube. For video, the other server must also allow access from other sites with CORS headers.",
      },
      {
        question: "Are my files uploaded?",
        answer:
          "No. Files you open stay on your device. If you enter a URL, your browser loads the media directly from that server.",
      },
    ],
  },
  "og-preview": {
    title: "Open Graph Preview – Check Social Share Cards and Tags",
    intro:
      "OG Preview shows roughly how a link will look on X, Facebook, LinkedIn, Discord, and Slack. Load the tags from a public page or type them yourself, edit the title, description, and image, and copy the finished Open Graph and Twitter Card tags. The tool warns about missing tags and long text.",
    steps: [
      "Enter a page address under Fetch from URL and click Fetch, or fill in the fields by hand.",
      "Edit og:title, og:description, og:image, and the other values.",
      "Switch between the platform tabs to compare the cards.",
      "Click Copy Meta Tags and paste the tags into the head of your page.",
    ],
    faq: [
      {
        question: "What is the best size for an og:image?",
        answer:
          "1200 by 630 pixels is a good size for most platforms. Use an absolute https:// address that anyone can open without signing in.",
      },
      {
        question: "Why does Facebook or LinkedIn still show the old image?",
        answer:
          "They cache the preview. After you change the tags, load the page in Facebook's Sharing Debugger or LinkedIn's Post Inspector to make them read it again.",
      },
      {
        question: "Can I preview a page on localhost?",
        answer:
          "Fetch cannot reach it, because the page is loaded through a public proxy. Type the values into the fields instead.",
      },
      {
        question: "Is the URL I enter sent anywhere?",
        answer:
          "Yes. Fetch sends the address to api.allorigins.win, a third-party proxy that downloads the page. Do not use private links. The preview image is loaded from its own server. Text you type stays in your browser.",
      },
    ],
  },
  "placeholder-image": {
    title: "Placeholder Image Generator – Custom Size, Color, Text",
    intro:
      "Placeholder Image creates simple dummy images for mockups and tests. Set the size, colors, font, and text, then download a PNG, JPEG, WebP, or SVG. You can also copy it as a data URL or as a ready-made img tag, so it works offline and needs no image service.",
    steps: [
      "Enter a width and height up to 4096 pixels, or choose a preset.",
      "Set the background and text colors.",
      "Type your own text, or leave it empty to show the dimensions.",
      "Choose PNG, JPEG, WebP, or SVG.",
      "Click Download, Copy Data URL, or Copy <img> Tag.",
    ],
    faq: [
      {
        question: "Which format is best for a placeholder image?",
        answer:
          "SVG is usually the smallest and stays sharp at any size. Use PNG or JPEG when you need to test uploads or code that accepts only those formats.",
      },
      {
        question: "Can I link to a placeholder image by URL?",
        answer:
          "Not with this tool. It makes the image in your browser and does not host it. Use the data URL or save the file in your project.",
      },
      {
        question: "What size should a social media placeholder be?",
        answer: "The Social preset is 1200 by 630 pixels, a common size for link previews. The Instagram preset is a 1080 by 1080 square.",
      },
      { question: "Is anything uploaded?", answer: privacyAnswer },
    ],
  },
  "screen-recorder": {
    title: "Online Screen Recorder – Save WebM, MP4, or GIF Locally",
    intro:
      "Screen Recorder captures a screen, window, or browser tab without installing anything. You can add your microphone and shared tab or system audio, pause, and choose the quality. Afterwards, download the original or cut a short clip and export it as a GIF or a smaller MP4. A recording stops at 10 minutes or 128 MB.",
    steps: [
      "Choose a quality and turn on Microphone or Tab / system audio if you need them.",
      "Click Start recording and choose a screen, window, or tab in the browser dialog.",
      "Click Stop when you are done, then download the original.",
      "To make a clip, set the start and end, choose an export preset, and click the Convert button.",
    ],
    faq: [
      {
        question: "Why is there no sound in my screen recording?",
        answer:
          "Turn on Tab / system audio before you start, and also allow audio in the browser's share dialog. Sharing a browser tab is the most reliable choice. Many browsers and systems do not offer audio for a window or a whole screen.",
      },
      {
        question: "How do I record my screen as a GIF?",
        answer:
          "Record first, then choose Small GIF or Sharp GIF under Export a clip. A GIF clip can be up to 30 seconds and has no sound. An MP4 clip can be up to 60 seconds.",
      },
      {
        question: "Can I record my phone screen?",
        answer:
          "Usually not. Most mobile browsers do not support screen capture. Use the screen recorder built into your phone.",
      },
      {
        question: "Is my recording uploaded?",
        answer:
          "No. Recording and conversion run in your browser. The first conversion downloads the FFmpeg engine, about 32 MB, from this site. Save your recording before you close the page, because it is not stored.",
      },
    ],
  },
  "shadow-generator": {
    title: "CSS Shadow Generator – Box Shadow and Text Shadow",
    intro:
      "Shadow Generator creates CSS box-shadow and text-shadow values with sliders and a live preview. You can stack several shadows, use presets, make inset box shadows, and change the preview colors to match your design. Copy the finished CSS line when it looks right.",
    steps: [
      "Choose Box Shadow or Text Shadow.",
      "Move the Offset X, Offset Y, and Blur sliders. Box shadows also have Spread and Inset.",
      "Set the color. In the text field you can type eight-digit HEX to include opacity, such as #00000040.",
      "Click + Add Shadow to combine shadows, then copy the CSS.",
    ],
    faq: [
      {
        question: "What do the values in box-shadow mean?",
        answer:
          "In order they are: horizontal offset, vertical offset, blur, spread, and color. For example, 0 4px 6px -1px #00000030 moves the shadow 4px down, blurs it by 6px, and shrinks it by 1px.",
      },
      {
        question: "How do I make a soft, realistic shadow?",
        answer:
          "Use a low opacity, a larger blur, and a small vertical offset. Two or three light shadows together often look more natural than one dark shadow.",
      },
      {
        question: "What is the difference between box-shadow and drop-shadow?",
        answer:
          "box-shadow follows the rectangular box of an element, including rounded corners. filter: drop-shadow() follows the visible shape, such as a transparent PNG or SVG. This tool makes box-shadow and text-shadow.",
      },
      { question: "Is anything uploaded?", answer: privacyAnswer },
    ],
  },
  "svg-viewer": {
    title: "SVG Viewer and Editor – Optimize, Convert to PNG or JPG",
    intro:
      "SVG Viewer shows an SVG next to its code, so you can edit and preview it together. It can format the code, make it smaller with SVGO, change dimensions and colors, and export to PNG, JPG, ICO, a data URI, or a React Native component.",
    steps: [
      "Paste SVG code, drop a file, or click Upload.",
      "Click Prettify to format the code or Optimize to make it smaller.",
      "Change the size and click Apply, or edit colors on the Colors tab.",
      "Open the PNG, JPG, ICO, Data URI, or React Native tab to export, or click Download for the SVG.",
    ],
    faq: [
      {
        question: "How do I convert SVG to PNG in high resolution?",
        answer:
          "Open the PNG tab and choose 2x, 4x, a preset size, or Custom, then click Download PNG. SVG is a vector format, so shapes stay sharp when you enlarge them.",
      },
      {
        question: "Why does Rotate or Flip not change my downloaded file?",
        answer:
          "The Rotate, Flip X, and Flip Y buttons change only the preview. The code and the exported files stay as they were.",
      },
      {
        question: "Is it safe to optimize an SVG with SVGO?",
        answer:
          "The result usually looks the same, but SVGO can remove or shorten ids and unused parts. Check the preview and keep a copy, especially if your CSS or JavaScript uses ids in the SVG.",
      },
      {
        question: "Is my SVG uploaded?",
        answer:
          "No. Editing and exporting run in your browser. If the SVG links to outside images, your browser may load them from their servers. Open only SVG code you trust, because it is shown inside the page.",
      },
    ],
  },
  "video-editor": {
    title: "Online Video Editor – Trim, Join, and Caption, No Upload",
    intro:
      "Video Editor is a multi-track editor that runs in your browser. Split, trim, and join clips, add titles, subtitles, images, transitions, zooms, and keyframes, and adjust color, speed, and sound. You can also record your screen or voice. Export MP4, WebM, GIF, WAV, or a single frame, with no watermark.",
    steps: [
      "Click Import, or drop video, audio, image, or SRT and VTT files on the page.",
      "Arrange the clips on the timeline. Press S to split a clip at the playhead.",
      "Select a clip to change its speed, sound, position, color, or transitions.",
      "Add titles from the Text tab, or shapes and zooms from Extras.",
      "Click Export, then choose the format, resolution, and quality.",
    ],
    faq: [
      {
        question: "How do I trim a video online without uploading it?",
        answer:
          "Import the video, move the playhead to the cut point, and press S. Select the part you do not want and press Delete, then export. The file is processed on your own computer.",
      },
      {
        question: "How do I make a vertical video for Shorts or Reels?",
        answer:
          "With no clip selected, set the canvas size to Vertical 9:16. Then select the video and click Fill to cover the whole canvas, and move it if something important is cut off.",
      },
      {
        question: "Why does the export fail or a file not open?",
        answer:
          "The browser must be able to decode the file and encode the result. Try a lower resolution and a current version of Chrome, Edge, or Safari. For a GIF, keep the project short.",
      },
      {
        question: "Are my videos uploaded, and is my project saved?",
        answer:
          "Nothing is uploaded. The project and its files are saved in this browser's storage when there is enough space. Clearing the site data deletes them, so export your work and keep the originals.",
      },
    ],
  },
  "pdf-tools": {
    title: "PDF Tools – Merge, Split, Compress, and Sign PDFs Online",
    intro:
      "This page has 16 PDF tools in one place. You can merge, split, organize, rotate, compress, and crop PDFs, convert between PDF and images, turn HTML into a PDF, extract images, add watermarks and page numbers, cover areas, place a signature, read scanned text, and compare two files. Your PDF files are processed in your browser.",
    steps: [
      "Choose a tool from the Organize, Convert, Edit, or Advanced group.",
      "Drop your PDF, or click to browse. Merge accepts several files.",
      "Set the options, such as page ranges like 1-3, 5, 7-9.",
      "Click the action button. The new file downloads and your original is not changed.",
    ],
    faq: [
      {
        question: "How can I make a PDF smaller?",
        answer:
          "Use Compress. Smart mode saves the JPEG images inside the PDF again and keeps the text selectable. Rasterize pages turns each page into a picture, which can be smaller but removes selectable text. A PDF with mostly text may not shrink.",
      },
      {
        question: "Does Redact really remove the text?",
        answer:
          "No. It draws black boxes, and the text below can still be copied. To remove it, run the redacted file through Compress with Rasterize pages, then check the result before you share it.",
      },
      {
        question: "Is the signature a digital signature?",
        answer:
          "No. Sign places a picture of your signature on the page and writes your name and the date in the file properties. It does not use a certificate. If a PDF already has a digital signature, changing the file normally makes that signature invalid.",
      },
      {
        question: "Are my PDF files uploaded?",
        answer:
          "No, PDF files stay on your device. A few tools load other things: OCR downloads its engine and language data from the jsDelivr CDN, Sign loads fonts from Google Fonts, and HTML to PDF in URL mode requests the address you enter.",
      },
    ],
  },
};
