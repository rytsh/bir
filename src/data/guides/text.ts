import { privacyAnswer, type ToolGuide } from "./types.ts";

export const textGuides: Record<string, ToolGuide> = {
  "ansi-colors": {
    title: "ANSI Color Codes – Terminal Escape Code Generator & Preview",
    intro:
      "Build an ANSI escape code by choosing a text color, a background color, and styles such as bold or underline. The Generate tab offers the 16 standard colors and shows reference tables for color and style codes. The Preview tab shows how text that already contains ANSI codes looks.",
    steps: [
      "On the Generate tab, enter your text and choose an escape format such as \\x1b, \\033, or \\e.",
      "Choose the foreground color, background color, and text styles.",
      "Select Copy and paste the code into your script.",
      "To check existing output, paste it into the Preview tab.",
    ],
    faq: [
      {
        question: "What is the ANSI code for red text?",
        answer: "Code 31 sets red text and 91 sets bright red. For example, printf '\\033[31mError\\033[0m\\n' prints Error in red. The final code, 0, resets the style.",
      },
      {
        question: "What is the difference between \\e, \\033, and \\x1b?",
        answer: "They all stand for the same escape character. Only the notation differs. \\033 works in most shells and in C, \\x1b works in JavaScript and Python, and \\e works in Bash but not in JavaScript or Python strings.",
      },
      {
        question: "Does the preview support 256 colors and RGB?",
        answer: "No. The generator and the preview handle the 16 standard colors and text styles. Codes that start with 38;5 or 38;2 are not shown correctly.",
      },
    ],
  },
  "ascii-art": {
    title: "ASCII Art Generator – Text Banners & Image to ASCII",
    intro:
      "Turn text into a banner with FIGlet fonts such as Standard, Slant, or ANSI Shadow, or convert an image into ASCII characters or Braille dots. You can edit the result as text or on a grid, color it on the Paint tab, and copy it as plain text or with ANSI color codes.",
    steps: [
      "For a text banner, open the Generator tab, type your text, choose a font, and select Copy.",
      "For an image, open the Editor tab, choose the image, set the width and character set, and select Convert into editor.",
      "Change the result in Text mode, or draw in Grid mode with the brushes.",
      "To add color, open the Paint tab, paint the characters, and select Copy ANSI.",
    ],
    faq: [
      {
        question: "Why does my ASCII art look broken after I paste it?",
        answer: "ASCII art needs a font where every character has the same width. Use a monospace font or a code block, and turn off line wrapping.",
      },
      {
        question: "How do I convert an image to ASCII art?",
        answer: "Open the Editor tab, choose the image under Image to ASCII, and select Convert into editor. Try Invert brightness if the picture looks like a negative on your background.",
      },
      {
        question: "Is my image uploaded?",
        answer: "No. The image is converted in your browser. Some web fonts for the editor are downloaded from Google Fonts, but your text and image are not sent.",
      },
    ],
  },
  "ascii-table": {
    title: "ASCII Table – Decimal, Hex, Octal & Binary Character Codes",
    intro:
      "The table shows all 128 ASCII characters, including the control characters. Select a character to see its decimal, hexadecimal, octal, binary, and URL-encoded values. You can also show codes 128 to 255.",
    steps: [
      "Find a character in the grid. The row gives the first hex digit and the column gives the second.",
      "Select it to see its codes and, for some control characters, its escape sequence.",
      "Select a value to copy it.",
      "Turn on Extended (128-255) to see the additional characters.",
    ],
    faq: [
      {
        question: "What is the ASCII code for A?",
        answer: "Uppercase A is 65 (hex 41) and lowercase a is 97 (hex 61). The lowercase code of a letter is always 32 higher than the uppercase code.",
      },
      {
        question: "What is the difference between LF and CR?",
        answer: "LF (line feed) is code 10 and is written \\n. CR (carriage return) is code 13 and is written \\r. Linux and macOS end lines with LF, while Windows uses CR followed by LF.",
      },
      {
        question: "Is extended ASCII part of ASCII?",
        answer: "No. ASCII has only 128 characters. Codes 128 to 255 depend on the character set. This table uses the Unicode characters with those numbers, which match Latin-1. Codes 128 to 159 are control characters and may look empty.",
      },
    ],
  },
  "code-screenshot": {
    title: "Code Screenshot – Turn Code into an Image (PNG or SVG)",
    intro:
      "Make an image of your source code with syntax highlighting, a theme, and a background. You can highlight lines, show a diff, add a window title, and choose a size for X, LinkedIn, or Instagram. Copy the image or export it as PNG or SVG.",
    steps: [
      "Paste your code or select Open file. Files can be up to 1 MB.",
      "Choose the language, theme, background, and size.",
      "Enter line numbers such as 3,5-8 to highlight them, or turn on Diff view.",
      "Select Copy image, Export PNG, or Export SVG.",
    ],
    faq: [
      {
        question: "How do I make a code screenshot with a transparent background?",
        answer: "Turn on Transparent under Background, then export the image as PNG or SVG.",
      },
      {
        question: "How do I get a sharper image?",
        answer: "Increase the PNG scale next to the export buttons. It goes up to 4x. SVG can be enlarged without a fixed pixel size.",
      },
      {
        question: "Can I save my settings?",
        answer: "Yes. The tool remembers your last settings in this browser. You can also save them as named profiles. Your code is not saved.",
      },
      {
        question: "Is my code uploaded?",
        answer: "No. The image is made in your browser. The code fonts are downloaded from Google Fonts unless you choose System.",
      },
    ],
  },
  "text-diff": {
    title: "Text Diff – Compare Two Texts or JSON Documents Online",
    intro:
      "Compare two texts line by line and see which lines were added or removed. You can view the result side by side or in one column. JSON Mode formats both documents first, so differences in spacing are ignored.",
    steps: [
      "Paste the original on the left and the changed version on the right.",
      "Read the differences below the editors. They update as you type.",
      "Turn on Inline Mode to see all changes in one column.",
      "For JSON, turn on JSON Mode. Sort Object Keys ignores differences in key order.",
    ],
    faq: [
      {
        question: "How do I compare two JSON files and ignore key order?",
        answer: "Paste the contents of both files, turn on JSON Mode, and keep Sort Object Keys on. The order of items in arrays still matters.",
      },
      {
        question: "Why are lines that look the same marked as different?",
        answer: "The comparison is exact, so a trailing space, a tab instead of spaces, or a different letter case counts as a change.",
      },
      {
        question: "Does it show changed words inside a line?",
        answer: "No. It compares whole lines. A changed line appears as one removed line and one added line.",
      },
      { question: "Is my text uploaded?", answer: privacyAnswer },
    ],
  },
  "docx-editor": {
    title: "DOCX Editor – Edit Word Documents Online",
    intro:
      "Open a Word .docx file, edit it in the browser, and download it again as .docx. The editor has a formatting toolbar, a ruler, an outline, and zoom. In Suggesting mode, your edits are recorded as tracked changes.",
    steps: [
      "Select Open or drop a .docx file on the page. You can also start with the empty document.",
      "Choose Editing, Suggesting, or Viewing.",
      "Make your changes.",
      "Select Download to save the document as .docx.",
    ],
    faq: [
      {
        question: "Can I edit a Word document without Microsoft Word?",
        answer: "Yes. Open the .docx file here, edit it, and download it. Complex layouts may look slightly different than in Word, so check the result if the layout matters.",
      },
      {
        question: "Can I open old .doc files?",
        answer: "No. Only .docx files are supported. Save the .doc file as .docx in Word or LibreOffice first.",
      },
      {
        question: "Is my document saved automatically?",
        answer: "No. Select Download before you close or reload the page, or your changes will be lost.",
      },
      {
        question: "Is my document uploaded?",
        answer: "No. The document is opened and saved in your browser. The editor may download fonts from Google Fonts to display it.",
      },
    ],
  },
  "docx-viewer": {
    title: "DOCX Viewer – Open Word Files & Export to HTML or Markdown",
    intro:
      "Read a Word .docx document in your browser without installing Word. The viewer shows formatting, page breaks, headers, footers, and notes. You can also export the document as HTML or Markdown.",
    steps: [
      "Drop a .docx file on the page or select one.",
      "Read the document in the preview.",
      "Select Export HTML to keep the look, or Export Markdown to keep the text and basic structure.",
      "Select Clear to open another file.",
    ],
    faq: [
      {
        question: "How do I convert DOCX to Markdown?",
        answer: "Open the file and select Export Markdown. Headings, lists, bold, italic, and strikethrough text are converted. Page headers and footers are left out.",
      },
      {
        question: "Why does the document look different than in Word?",
        answer: "The browser uses a substitute when a font is not installed on your device, and it does not support every Word layout feature. This can move lines and page breaks.",
      },
      {
        question: "Can I open .doc files?",
        answer: "No. The older .doc format is not supported. Convert the file to .docx first.",
      },
      { question: "Is my document uploaded?", answer: privacyAnswer },
    ],
  },
  "emoji-picker": {
    title: "Emoji Picker – Search and Copy Emojis",
    intro:
      "Search nearly 4,000 emojis from Unicode 17 and copy one with a click. You can search in English or Turkish, or browse by category. Skin tone variants are included.",
    steps: [
      "Type a word such as heart, knot, or sigara, or choose a category.",
      "Select an emoji to copy it.",
      "Paste it into your message or document.",
    ],
    faq: [
      {
        question: "Why do I see an empty box instead of an emoji?",
        answer: "Your device does not have a picture for that emoji. New emojis need a recent operating system or emoji font.",
      },
      {
        question: "Why does an emoji look different on another device?",
        answer: "Unicode defines the character, but each system draws its own picture. The same emoji can look different on Apple, Google, and Microsoft devices.",
      },
      {
        question: "How do I copy an emoji with a skin tone?",
        answer: "Search for the emoji, such as waving hand. The skin tone variants appear as separate items that you can select and copy.",
      },
    ],
  },
  "text-escape": {
    title: "Escape & Unescape Text – JSON, HTML, URL, Regex, SQL",
    intro:
      "Escape special characters so text can be placed safely inside another format, or turn escaped text back into normal text. The tool supports JSON, HTML, URL, regex, shell, SQL, and CSV.",
    steps: [
      "Choose Escape or Unescape.",
      "Choose the format.",
      "Paste your text on the left. The result appears on the right.",
      "Select Copy, or select Swap to use the result as the new input and reverse the direction.",
    ],
    faq: [
      {
        question: "How do I escape quotes in JSON?",
        answer: "Put a backslash before each double quote, so \" becomes \\\". Backslashes become \\\\ and line breaks become \\n. The output does not include the outer quotes.",
      },
      {
        question: "Does escaping prevent SQL injection?",
        answer: "Do not rely on it. The SQL option only doubles single quotes. Use parameterized queries in your application.",
      },
      {
        question: "Can I escape a whole CSV file?",
        answer: "No. The CSV option treats all of the input as one field. Escape each field separately.",
      },
      { question: "Is my text uploaded?", answer: privacyAnswer },
    ],
  },
  "lorem-ipsum": {
    title: "Lorem Ipsum Generator – Words, Sentences, Paragraphs",
    intro:
      "Create placeholder text for a design or test page. Choose the number of words, sentences, or paragraphs. The words are picked at random from a Latin word list, so each result is different.",
    steps: [
      "Choose Words, Sentences, or Paragraphs.",
      "Set how many you need, up to 100.",
      "Keep Start with \"Lorem ipsum\" on for the familiar opening, or turn it off.",
      "Select Copy, or Refresh for new text.",
    ],
    faq: [
      {
        question: "What does lorem ipsum mean?",
        answer: "It has no real meaning. It is a scrambled form of a Latin text by Cicero, On the Ends of Good and Evil, written in 45 BC.",
      },
      {
        question: "Why do designers use lorem ipsum?",
        answer: "It fills a layout with text of natural length without drawing attention to the content. Replace it before you publish.",
      },
    ],
  },
  "markdown-preview": {
    title: "Markdown Preview – Live Editor with Mermaid and Math",
    intro:
      "Write Markdown on the left and see the result on the right. The preview supports tables, task lists, highlighted code, Mermaid diagrams, and math formulas. You can copy the Markdown or the generated HTML.",
    steps: [
      "Type or paste Markdown in the editor. The preview updates as you type.",
      "Use Expand to give the editor or preview the full width.",
      "Select Copy HTML or Copy Markdown.",
    ],
    faq: [
      {
        question: "How do I add a Mermaid diagram in Markdown?",
        answer: "Start a code block with ```mermaid, write the diagram, and close the block with ```. If the diagram has a mistake, its code is shown instead.",
      },
      {
        question: "How do I write a math formula?",
        answer: "Put a formula in the text between single dollar signs, such as $E = mc^2$. Use double dollar signs for a formula on its own line.",
      },
      {
        question: "Is my text saved?",
        answer: "No. The text is lost when you reload the page. Use Notepad on this site if you want to keep notes in your browser.",
      },
      {
        question: "Is my text uploaded?",
        answer: "No. Markdown is converted in your browser. The style file for math is loaded from a public CDN, and images you link to are loaded from their own sites.",
      },
    ],
  },
  "nato-alphabet": {
    title: "NATO Phonetic Alphabet Converter – Alfa, Bravo, Charlie",
    intro:
      "Convert text to code words from the NATO phonetic alphabet, so you can spell a name or booking code clearly over the phone or radio. The full list of letters and numbers is shown below the converter.",
    steps: [
      "Type or paste your text.",
      "Read the code words, or select Copy.",
      "Use the reference table to look up a single letter.",
    ],
    faq: [
      {
        question: "What is the full NATO phonetic alphabet?",
        answer: "Alfa, Bravo, Charlie, Delta, Echo, Foxtrot, Golf, Hotel, India, Juliett, Kilo, Lima, Mike, November, Oscar, Papa, Quebec, Romeo, Sierra, Tango, Uniform, Victor, Whiskey, X-ray, Yankee, Zulu.",
      },
      {
        question: "Why is it spelled Alfa and not Alpha?",
        answer: "The official spelling is Alfa because speakers of some languages would not read ph as f. For the same reason, the official spelling of Juliett ends in two t's.",
      },
      {
        question: "What happens to punctuation and accented letters?",
        answer: "They stay as they are, because they have no code word in the table. Spaces are shown as (space).",
      },
    ],
  },
  notepad: {
    title: "Online Notepad – Markdown Notes Saved in Your Browser",
    intro:
      "Write Markdown notes, sort them into folders, and see a live preview. Notes are saved automatically in this browser. You can also store other files next to your notes and preview common images, videos, audio, PDF, and text files.",
    steps: [
      "Select Note to create a note, then type a title and your text.",
      "Create folders and drag items to organize them.",
      "Choose Editor, Split, or Preview.",
      "Download a note as .md or a folder as .zip to keep a backup.",
    ],
    faq: [
      {
        question: "Where are my notes stored?",
        answer: "They are stored in IndexedDB, the browser's own database on your device. They are not sent to a server and do not sync to other devices or browsers.",
      },
      {
        question: "Can I lose my notes?",
        answer: "Yes. Clearing the browser data for this site deletes them, and notes made in a private window are deleted when you close it. Download important notes as a backup.",
      },
      {
        question: "Can I import existing notes?",
        answer: "Yes. Import .md or .markdown files to open them as notes. Other file types are stored as files, and you can preview or download them.",
      },
    ],
  },
  "text-obfuscator": {
    title: "Text Obfuscator – Mask Text, ROT13 & Leetspeak",
    intro:
      "Hide part or all of a text before you share it. Replace characters with asterisks, dots, or another symbol, or use ROT13, leetspeak, reversed text, or lookalike Unicode letters. By default, the first and last 4 characters stay visible.",
    steps: [
      "Choose an obfuscation method.",
      "Paste your text.",
      "Set how many characters to keep at the start and end, or turn off Partial obfuscation to change everything.",
      "Check the result and select Copy.",
    ],
    faq: [
      {
        question: "Why is my short text not hidden?",
        answer: "Partial obfuscation keeps the first and last 4 characters, so text of 8 characters or less stays unchanged. Lower these numbers or turn off Partial obfuscation.",
      },
      {
        question: "Is ROT13 encryption?",
        answer: "No. ROT13 moves each letter 13 places and anyone can reverse it by applying it again. Reversed text and leetspeak are also easy to read. Do not use them to protect secrets.",
      },
      {
        question: "Which method is safest for a password or API key?",
        answer: "Replace everything with a symbol and turn on Fixed length. This also hides how long the original text is.",
      },
      { question: "Is my text uploaded?", answer: privacyAnswer },
    ],
  },
  "text-transform": {
    title: "Text Transform – Sort Lines, Remove Duplicates, Change Case",
    intro:
      "Clean up and change text with one click. You can sort lines, remove duplicates and empty lines, change letter case, add quotes and commas, join or split lines, and remove spaces. If you select part of the text, only that part changes.",
    steps: [
      "Paste your text or select Load File.",
      "Select a part of the text if you do not want to change all of it.",
      "Choose a function, such as Alphabetize or Unique Lines.",
      "Select Copy, or select Restore Original to go back to the text you pasted or loaded.",
    ],
    faq: [
      {
        question: "How do I remove duplicate lines?",
        answer: "Select Unique Lines. The first copy of each line stays and the order does not change. Lines must match exactly, so use Trim Lines first if some have extra spaces.",
      },
      {
        question: "How do I turn a column into a comma-separated list?",
        answer: "Paste the column with one value per line, then select Join Lines with a comma as the separator. To quote the values for SQL, select 'Quotes' + Commas first.",
      },
      {
        question: "How do I sort numbers correctly?",
        answer: "Use Numeric Sort. Alphabetize compares text, so it places 10 before 2.",
      },
      { question: "Is my text uploaded?", answer: privacyAnswer },
    ],
  },
  chronometer: {
    title: "Online Stopwatch – Chronometer with Lap Times",
    intro:
      "Measure time to a hundredth of a second and record laps. The lap table shows the time of each lap and the total time. With two or more laps, you also see the average, best, and worst lap.",
    steps: [
      "Select Start or press Space.",
      "Select Lap or press L to record a lap.",
      "Press Space to pause or resume.",
      "While it is paused, press R or select Reset to clear the time and laps.",
    ],
    faq: [
      {
        question: "Does the stopwatch keep running in another tab?",
        answer: "Yes. It uses the device clock, so the time is correct when you return to the tab. Reloading or closing the page resets it.",
      },
      {
        question: "What is the difference between split and total?",
        answer: "In this table, Split is the time since the previous lap, and Total is the time since the start.",
      },
      {
        question: "How accurate is an online stopwatch?",
        answer: "The display shows hundredths of a second, but your reaction time adds much more, often about 0.2 seconds. It is not suitable for official timing.",
      },
    ],
  },
  "countdown-timer": {
    title: "Countdown Timer – Fullscreen Online Timer with Alarm",
    intro:
      "Set a countdown of up to 99 hours and show it in fullscreen, in a separate window, or in a small floating video. You can change the colors and font. When the time is up, the timer can play a sound, flash, and send a browser notification.",
    steps: [
      "Enter the time or choose a preset such as Pomodoro (25 minutes).",
      "Choose a color theme and what should happen at the end.",
      "Select Start.",
      "Use the fullscreen button for a large display. Press Space there to pause or resume.",
    ],
    faq: [
      {
        question: "Does the timer work in a background tab?",
        answer: "Yes, but browsers slow down background tabs. After a few minutes in the background, the alarm can be up to about a minute late. Keep the timer visible when exact timing matters.",
      },
      {
        question: "How do I keep the timer on top of other windows?",
        answer: "Open the PiP Video tab and select the Picture-in-Picture button. The browser must support Picture-in-Picture.",
      },
      {
        question: "Why is there no sound at the end?",
        answer: "Check that Sound Alert is on, the tab is not muted, and your device volume is up. The computer must also stay awake.",
      },
      {
        question: "Are my settings saved?",
        answer: "Yes. The time, colors, font, and alert options are saved in this browser. A running countdown is not saved when you reload the page.",
      },
    ],
  },
  "world-clock": {
    title: "World Clock – Compare Time Zones Side by Side",
    intro:
      "See the current time in several cities on one board. Each clock shows the date, UTC offset, difference from your reference city, and whether it is day or night there. Your cities are saved in this browser.",
    steps: [
      "Select Add city and search for a city or time zone, such as Asia/Tokyo.",
      "Select Edit clocks to rename, move, or remove a clock, or to set the reference city.",
      "Open Appearance to change the time format, spacing, and columns.",
      "Select Fullscreen to show only the clocks.",
    ],
    faq: [
      {
        question: "Does the world clock adjust for daylight saving time?",
        answer: "Yes. It uses the time zone data in your browser, which includes daylight saving rules. An outdated browser can miss a recent rule change.",
      },
      {
        question: "What if my city is not in the list?",
        answer: "Choose a larger city in the same time zone and enter your city's name as the display name.",
      },
      {
        question: "What is the difference between UTC and GMT?",
        answer: "UTC is the time standard used worldwide, and GMT is a time zone. For everyday use, both show the same time. The United Kingdom uses GMT in winter and is one hour ahead in summer.",
      },
      {
        question: "Why is the time wrong?",
        answer: "The clocks follow the clock of your device. Turn on automatic time in your system settings.",
      },
    ],
  },
  "font-subset": {
    title: "Font Subsetter – Make Web Fonts Smaller, Convert to WOFF2",
    intro:
      "Font Subsetter removes the characters you do not need from a font, which often makes it many times smaller. Choose character sets, paste the text you will show, or enter Unicode ranges. You get a WOFF2, TTF, or OTF file and the CSS to use it.",
    steps: [
      "Open a TTF, OTF, WOFF, or WOFF2 font.",
      "Choose the characters to keep.",
      "Select Make font and check the preview.",
      "Download the font and copy the CSS.",
    ],
    faq: [
      { question: "How do I convert TTF to WOFF2?", answer: "Open the TTF file, choose every character set you need, keep WOFF2 as the format, and select Make font. Characters outside your selection are removed." },
      { question: "Which characters does Turkish need?", answer: "Choose Basic Latin and Turkish. That covers ç, ğ, ı, İ, ö, ş, ü, the letters with a circumflex, and the lira sign." },
      { question: "Do variable fonts work?", answer: "Yes. The axes, such as weight, are kept." },
      { question: "Is my font uploaded?", answer: privacyAnswer },
    ],
  },
};
