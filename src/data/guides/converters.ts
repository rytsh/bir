import { privacyAnswer, type ToolGuide } from "./types.ts";

export const convertersGuides: Record<string, ToolGuide> = {
  "archive-manager": {
    title: "Open and Create ZIP, TAR, RAR, and 7z Files Online",
    intro:
      "Archive Manager opens ZIP, TAR, TAR.GZ, GZIP, RAR, and 7z files in your browser. You can look inside, preview text and images, rename or remove files, and download single files. You can also pack your own files and folders into a new ZIP, TAR, or TAR.GZ archive.",
    steps: [
      "Drop an archive on the page, or use “Add files to pack” or “Add folder” to start a new one.",
      "Enter the password if the ZIP, RAR, or 7z file is protected.",
      "Select a file name to preview or rename it, or use its download button to save only that file.",
      "Choose ZIP, TAR, or TAR.GZ and a compression level, then select Export. Tick files first to use “Export selected”.",
    ],
    faq: [
      { question: "How do I open a RAR or 7z file without installing a program?", answer: "Drop the file on the page. RAR and 7z files can be opened and extracted here, but not created. Export the files as ZIP or TAR instead." },
      { question: "Can I create a password-protected ZIP?", answer: "No. Exported archives are never encrypted, even when the original archive had a password." },
      { question: "Is there a size limit?", answer: "Memory protection stops at 256 MB of unpacked data or 5,000 files. You can turn it off, but a very large archive may freeze the tab." },
      { question: "Are my files uploaded?", answer: privacyAnswer },
    ],
  },
  "bitwise-calculator": {
    title: "Bitwise Calculator – AND, OR, XOR, NOT, and Bit Shifts",
    intro:
      "Calculate AND, OR, XOR, NOT, left shift, and right shift on 8, 16, or 32-bit values. Enter numbers in decimal, hexadecimal, or binary and see the result in all three. The bit view shows each bit, and you can click a bit of an input to flip it.",
    steps: [
      "Choose the bit width and the input format: Dec, Hex, or Bin.",
      "Enter Value A and choose an operation.",
      "Enter Value B, or the shift amount for a shift.",
      "Read or copy the result, or click bits in the Bit Visualization to change the inputs.",
    ],
    faq: [
      { question: "What is XOR used for?", answer: "XOR gives 1 where the two bits differ. It is often used to flip chosen bits with a mask, and to compare two values: equal values give 0." },
      { question: "Why is NOT 5 a large number instead of -6?", answer: "The result is shown as an unsigned number. In 32 bits, NOT 5 is 4294967290, which has the same bits as -6 in two's complement." },
      { question: "What does a left shift do?", answer: "It moves all bits to the left and fills with zeros. Each step multiplies the value by 2, as long as no bits are lost past the chosen width." },
      { question: "Are my values uploaded?", answer: privacyAnswer },
    ],
  },
  "chmod-calculator": {
    title: "Chmod Calculator – Octal and Symbolic Linux Permissions",
    intro:
      "Convert Linux and Unix file permissions between octal, such as 755, and symbolic, such as rwxr-xr-x. Tick the permissions for owner, group, and others, and set the SetUID, SetGID, and sticky bits. The tool writes the chmod command, the ls -l form, and a umask.",
    steps: [
      "Type an octal or symbolic value, tick the boxes in the grid, or choose one of the common permissions.",
      "Set SetUID, SetGID, or Sticky if you need them.",
      "Enter the target name and tick Directory or “Recursive (-R)” if they apply.",
      "Copy the chmod command.",
    ],
    faq: [
      { question: "What does chmod 755 mean?", answer: "The owner can read, write, and execute (7). The group and others can read and execute (5). It is common for directories and programs." },
      { question: "What is the difference between 644 and 755?", answer: "755 includes the execute permission and 644 does not. Use 644 for normal files, and 755 for programs and directories, where execute means you can enter the directory." },
      { question: "Which permissions should an SSH key have?", answer: "Use 600 for the private key and 700 for the ~/.ssh directory. SSH refuses a private key that other users can read." },
      { question: "Is chmod 777 safe?", answer: "Usually not. It lets every user on the system change the file. Give access to the right owner or group instead." },
    ],
  },
  "cron-parser": {
    title: "Cron Expression Parser – Next Runs, Builder, and Heatmap",
    intro:
      "Read a five-field cron expression in plain English and see its next and previous run times. The Builder tab makes an expression from simple choices. The Visualizer tab shows a heatmap by weekday and hour, and can compare two schedules.",
    steps: [
      "Enter an expression in the Parser tab or choose a preset.",
      "Read the description and the lists of next and previous runs. You can change the reference time and show up to 50 of each.",
      "Use the Builder tab to choose minutes, hours, days, and months without writing the syntax.",
      "Open the Visualizer tab to see the pattern over 7 days, 30 days, or 1 year. Tick “Compare with” to add a second expression.",
    ],
    faq: [
      { question: "What does */5 * * * * mean?", answer: "It runs every 5 minutes. The five fields are minute, hour, day of month, month, and day of week." },
      { question: "Which time zone are the run times in?", answer: "The one in the Timezone setting: your browser's zone, UTC, or any zone such as Europe/Istanbul. Daylight saving time is included. Your own cron service normally uses the time zone of its server, so choose the same one." },
      { question: "What if both day of month and day of week are set?", answer: "This tool shows days that match both, so 0 0 13 * 5 means Friday the 13th. Standard cron, such as crontab on Linux and Kubernetes CronJobs, runs when either one matches: on every 13th and on every Friday. To see those runs, choose “either matches (standard cron)” above the results." },
      { question: "Are seconds or names such as MON supported?", answer: "No. Use five fields with numbers, where 0 is Sunday. Shortcuts such as @daily are not supported either." },
    ],
  },
  "currency-exchange": {
    title: "Currency Converter – ECB Exchange Rates and History",
    intro:
      "Convert between about 30 currencies with the daily reference rates of the European Central Bank. The tool also shows your amount in other popular currencies and a chart from 1 week to 5 years. Choose a date to use an older rate, back to 4 January 1999.",
    steps: [
      "Enter the amount and choose the From and To currencies.",
      "Read the result and the rate in both directions.",
      "Choose a date to use a past rate, or select Clear to return to the latest one.",
      "Change the chart period with the buttons from 1W to 5Y.",
    ],
    faq: [
      { question: "How often are the rates updated?", answer: "Once per working day, usually around 16:00 Central European Time. They are not live market prices. For weekends and holidays, the last published rate is used." },
      { question: "Why does my bank give a different rate?", answer: "These are reference rates. Banks and card companies normally add a margin or a fee." },
      { question: "How do I find the exchange rate for a past date?", answer: "Set the Date field. The result shows the date of the rate that was used, which can be earlier if the day had no published rate." },
      { question: "Is my data sent anywhere?", answer: "The page asks the Frankfurter API for rates, so that service receives the currency codes and dates. The amount is calculated in your browser and is not sent." },
    ],
  },
  "data-converter": {
    title: "JSON, YAML, TOML, XML, and CSV Converter Online",
    intro:
      "Convert data between JSON, JSON Lines, YAML, TOML, TOON, XML, INI, CSV, and Properties. The result updates while you type. You can sort keys, choose the indentation, compare estimated token counts, and open the data as a table.",
    steps: [
      "Choose the Source and Output formats.",
      "Paste or type your data on the left.",
      "Set Indent and “Sort keys” if you need them.",
      "Copy the result, or select Swap to convert it back.",
    ],
    faq: [
      { question: "How do I convert JSON to CSV?", answer: "Choose JSON as the source and CSV as the output. Use a list of objects, where each object becomes a row. Nested objects and lists are written as JSON text in one cell, so flatten them first if you need separate columns." },
      { question: "Why can't my JSON array be converted to TOML?", answer: "A TOML file must be a table of keys and values. Put the array inside an object, for example {\"items\": [...]}." },
      { question: "Are comments and XML attributes kept?", answer: "Comments are lost, because only the data is converted. XML attributes are kept as keys that start with @_, and such keys become attributes again in XML output." },
      { question: "Is my data uploaded?", answer: privacyAnswer },
    ],
  },
  "document-converter": {
    title: "Document Converter – Markdown, Word, EPUB, HTML, LaTeX",
    intro:
      "Convert documents between Markdown, HTML, Word (DOCX), RTF, EPUB, ODT, reStructuredText, LaTeX, DocBook, AsciiDoc, Org Mode, and MediaWiki, or save them as plain text. The tool runs Pandoc in your browser. Pandoc is a download of about 56 MB and is loaded when you convert for the first time.",
    steps: [
      "Choose the From and To formats.",
      "Paste your text or select Upload. For DOCX, EPUB, and ODT, drop the file on the page.",
      "Select Convert and wait for Pandoc to load.",
      "Copy the text or download the file.",
    ],
    faq: [
      { question: "How do I convert Word to Markdown?", answer: "Choose Word (DOCX) as the From format and Markdown as the To format, add the file, and select Convert. Headings, lists, and links are kept, but exact page layout is not." },
      { question: "Can it create or read PDF files?", answer: "No. Convert to DOCX or HTML, open the file, and use print to PDF." },
      { question: "Why does the HTML or LaTeX output have no header?", answer: "HTML, LaTeX, and RTF output contains only the document content. Add the surrounding code yourself, or choose DOCX or ODT if you need a complete file to open in a word processor." },
      { question: "Are my documents uploaded?", answer: "No. Pandoc is downloaded to your browser and converts the document there." },
    ],
  },
  formatter: {
    title: "Code Formatter – JSON, SQL, YAML, HTML, CSS, and XML",
    intro:
      "Format JSON, YAML, TOML, Markdown, CSS, HTML, XML, CSV, and SQL. JSON, CSS, HTML, and SQL can also be minified. For SQL you can choose one of 16 dialects, such as PostgreSQL, MySQL, or BigQuery, and the case of keywords. A label shows whether the input is valid.",
    steps: [
      "Choose the format and paste your code.",
      "Choose the indentation, or Minified where it is available.",
      "For SQL, choose the dialect and keyword case. For JSON, YAML, and TOML, you can sort the keys.",
      "Select Format and copy the result. Ctrl+Z brings the original back.",
    ],
    faq: [
      { question: "How do I minify JSON?", answer: "Choose JSON, set Indent to Minified, and select Format. All spaces and line breaks between values are removed." },
      { question: "Are comments kept?", answer: "Not in YAML and TOML, because the data is read and written again. JSON with comments is not valid JSON and gives an error." },
      { question: "Can formatting HTML change my page?", answer: "It can. New line breaks are added around inline elements such as links, which can add or remove a visible space. The content of pre, textarea, script, and style elements is not changed." },
      { question: "Is my code uploaded?", answer: privacyAnswer },
    ],
  },
  "julian-converter": {
    title: "Julian Date Converter – YYDDD and Astronomical JD",
    intro:
      "Two different things are called a Julian date, and this tool converts both. The first tab uses YYDDD: a two-digit year and the day of the year, as printed on food packages and used in older computer systems. The second tab uses the astronomical Julian Date (JD), a running count of days with fractions.",
    steps: [
      "Open “Julian Day Number (JDN)” for YYDDD codes, or “Julian Date (JD)” for the astronomical count.",
      "Type a calendar date or use the date picker to get the Julian value.",
      "Or enter a Julian value to get the calendar date.",
      "Copy the result.",
    ],
    faq: [
      { question: "How do I read a Julian date such as 25364?", answer: "The first two digits are the year and the last three are the day of the year. 25364 is day 364 of 2025, which is 30 December 2025." },
      { question: "Which century does a two-digit year mean?", answer: "Years 00 to 49 are read as 2000 to 2049, and 50 to 99 as 1950 to 1999." },
      { question: "Why does a Julian Date end in .5 at midnight?", answer: "The astronomical day starts at noon UTC, so midnight is half a day later. For example, 1 January 1970 at 00:00 UTC is JD 2440587.5." },
      { question: "Which time zone is used for JD?", answer: "Results are shown in UTC. A date without a time is read as midnight UTC, and a time without a zone is read as your local time. Add Z to the end of the time to enter UTC." },
    ],
  },
  luwi: {
    title: "Luwi – Parse Text and Log Files with a Lua Script",
    intro:
      "Luwi reads a text file line by line and passes each line to a function in your own Lua script. The script returns the fields it wants to keep, and you can download them as CSV. It suits fixed-width files and logs that normal CSV tools cannot read.",
    steps: [
      "Choose the input file (.txt, .log, .csv, or .dat) and your Lua script.",
      "Enter Tag 1, Tag 2, or both, to count lines that start with those values. At least one is required.",
      "Check the function name. The default is parse_line.",
      "Select Process File, then Download CSV.",
    ],
    faq: [
      { question: "What should my Lua function return?", answer: "A table with named fields, for example return {code = string.sub(line, 1, 3), text = string.sub(line, 5)}. Each name becomes a CSV column. Returning plain text or a list without names does not produce CSV rows." },
      { question: "Why do I get “expected table, found string”?", answer: "The script returned text, or it called a method such as line:sub(1, 3). Return a table, and write string.sub(line, 1, 3) instead." },
      { question: "Do the tags filter the output?", answer: "The tags set the two counts. Your function still receives every line, so check the start of the line in your script if you want different handling." },
      { question: "Are my files uploaded?", answer: "No. The Luwi parser is downloaded from the jsDelivr CDN, and your file and script are processed in your browser." },
    ],
  },
  "media-converter": {
    title: "Media Converter – Images, Video, Audio, and Video to GIF",
    intro:
      "Convert images, videos, and audio files in your browser with ImageMagick and FFmpeg. You can convert several files in one go, use presets, and set quality, size, frame rate, or bitrate. Videos can also become animated GIFs. The converters are downloaded when you first need them; FFmpeg is about 30 MB.",
    steps: [
      "Drop your files on the page. Use one type at a time: images, videos, or audio.",
      "Choose the output format and a preset, or change the settings yourself.",
      "Select Convert and wait for the files to finish.",
      "Open the Exports tab to download one file, or use Download All to get a ZIP.",
    ],
    faq: [
      { question: "How do I convert a video to a GIF?", answer: "Add the video and choose GIF as the output format. A smaller width, fewer frames per second, and fewer colors make the file smaller. GIFs have no sound." },
      { question: "Can I extract MP3 audio from a video?", answer: "No. Videos can be converted only to other video formats and GIF. Audio formats are for audio files." },
      { question: "Why is video conversion slow?", answer: "FFmpeg runs inside the browser on one processor thread and must keep the file in memory. Short clips work best. For long or very large videos, use FFmpeg on your computer." },
      { question: "Are my files uploaded?", answer: "No. The converter programs are downloaded from public CDNs, but your files are processed on your device." },
    ],
  },
  "number-converter": {
    title: "Number Base Converter – Binary, Hex, Decimal, Octal, Roman",
    intro:
      "Convert whole numbers between binary, octal, decimal, hexadecimal, and any base from 2 to 36. The common bases are always shown together, so one entry gives you all of them. Very large numbers stay exact. Roman numerals from 1 to 3999 work in both directions.",
    steps: [
      "Choose a mode: Base to Base, To Roman, or From Roman.",
      "Choose the From and To bases. For another base, choose Custom, then click the number field and enter 2 to 36.",
      "Type or paste the number.",
      "Copy the result, or any value under All Conversions. Select Swap to convert back.",
    ],
    faq: [
      { question: "How do I convert hexadecimal to decimal?", answer: "Choose Hexadecimal (16) as From and Decimal (10) as To, then enter the number without 0x. For example, FF is 255, because 15 × 16 + 15 = 255." },
      { question: "Can it convert negative numbers or fractions?", answer: "No. Only whole numbers from 0 up are supported. Use the Bitwise tool to see the bits of a negative number." },
      { question: "Why do Roman numerals stop at 3999?", answer: "Standard Roman numerals have no symbol above M (1000), and a symbol is repeated at most three times. MMMCMXCIX is therefore the largest number." },
      { question: "Are my numbers uploaded?", answer: privacyAnswer },
    ],
  },
  semver: {
    title: "Semver Calculator – Check npm Version Ranges",
    intro:
      "Check which versions match a semantic version range such as ^1.2.3 or ~1.2.3, with the same rules npm uses. You can load the real versions of a package from npm, compare and sort versions, and see the next major, minor, patch, or prerelease version.",
    steps: [
      "Enter a range in the Range Checker tab, or choose an example.",
      "Type versions, one per line, or enter a package name and select “Fetch from npm”.",
      "Read which versions match. The highest match is marked max.",
      "Use “Compare & Sort” to order versions, or “Parse & Bump” to get the next version.",
    ],
    faq: [
      { question: "What is the difference between ^ and ~ in package.json?", answer: "^1.2.3 allows minor and patch updates, up to but not including 2.0.0. ~1.2.3 allows only patch updates, up to but not including 1.3.0." },
      { question: "Why does ^0.2.3 not match 0.3.0?", answer: "The caret keeps the first number that is not zero. For versions below 1.0.0 a minor update may break things, so ^0.2.3 stops before 0.3.0." },
      { question: "Why is a beta version not matched?", answer: "Prereleases match only if the range has a prerelease of the same major.minor.patch version. Tick “Include prereleases” to change this." },
      { question: "Is anything sent to a server?", answer: "Only when you select “Fetch from npm”. The package name is then sent to the npm registry. Everything else is calculated in your browser." },
    ],
  },
  "timestamp-converter": {
    title: "Unix Timestamp Converter – Epoch to Date and Back",
    intro:
      "Convert a Unix timestamp to a readable date, or a date to a timestamp. Seconds and milliseconds are detected from the number of digits. You get ISO 8601, RFC 3339, and RFC 2822 formats, the relative time, and the ISO week, in UTC and a time zone you choose. The current timestamp is shown at the top.",
    steps: [
      "Enter a timestamp in seconds or milliseconds.",
      "Choose the Display Timezone.",
      "Copy the format you need.",
      "For the other direction, enter a date under “Date to Timestamp”.",
    ],
    faq: [
      { question: "How do I know if a timestamp is in seconds or milliseconds?", answer: "Current timestamps have 10 digits in seconds and 13 in milliseconds. This tool reads 13 or more characters as milliseconds. Shorten microseconds or nanoseconds to 13 digits first." },
      { question: "Does a Unix timestamp have a time zone?", answer: "No. It counts seconds since 1 January 1970 at 00:00 UTC, so it is the same everywhere. The time zone matters only when you display it as a date." },
      { question: "Why is my converted date a few hours off?", answer: "A date with a time but no zone is read as your local time, while a date alone is read as midnight UTC. Add Z for UTC or an offset such as +02:00 to be exact." },
      { question: "What is the year 2038 problem?", answer: "Systems that store the timestamp as a signed 32-bit number run out on 19 January 2038 at 03:14:07 UTC. Systems with 64-bit timestamps are not affected." },
    ],
  },
  "unit-converter": {
    title: "Unit Converter – Length, Weight, Temperature, and More",
    intro:
      "Convert between about 120 metric, imperial, and US units in 13 categories: length, weight, temperature, speed, area, volume, data storage, time, pressure, energy, power, frequency, and angle. Enter one value and see it in every other unit of the category at once.",
    steps: [
      "Choose a category.",
      "Enter the value and choose the unit you are converting from.",
      "Find the unit you need in the list and copy the result.",
    ],
    faq: [
      { question: "How do I convert Celsius to Fahrenheit?", answer: "Multiply by 1.8 and add 32. For example, 20 °C is 68 °F. In the tool, choose Temperature and set From to Celsius." },
      { question: "Is a kilobyte 1000 or 1024 bytes?", answer: "This tool uses 1024 for KB, MB, GB, and also for kilobits and megabits. Drive makers and network speeds normally use 1000, so their numbers differ." },
      { question: "Are US and imperial gallons the same?", answer: "No. A US gallon is about 3.785 liters and an imperial gallon is about 4.546 liters. Both are in the Volume list. Quart, pint, cup, and fluid ounce are US units." },
      { question: "Are my values uploaded?", answer: privacyAnswer },
    ],
  },
};
