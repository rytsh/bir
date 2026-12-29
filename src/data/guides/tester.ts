import { privacyAnswer, type ToolGuide } from "./types.ts";

export const testerGuides: Record<string, ToolGuide> = {
  "battery-status": {
    title: "Battery Status – Check Laptop or Phone Battery Level Online",
    intro:
      "See the battery level that your browser reports, whether the device is charging, and the estimated time until it is full or empty. This works in Chrome, Edge, and other Chromium-based browsers.",
    steps: [
      "Open the page in Chrome or Edge.",
      "Read the level and charging state.",
      "Leave the page open to record changes in the session history.",
      "Reload the page for a fresh reading.",
    ],
    faq: [
      {
        question: "Why does it not work in Firefox or Safari?",
        answer: "Firefox removed web access to the battery for privacy reasons, and Safari does not offer it. This also applies to other browsers on iPhone and iPad.",
      },
      {
        question: "Can this page show battery health?",
        answer: "No. Browsers do not share battery health, capacity, or charge cycles. Look in your system settings for that information.",
      },
      {
        question: "Why does my desktop computer show 100%?",
        answer: "A browser reports a full, charging battery when the device has no battery or when it cannot read the real status.",
      },
    ],
  },
  "bluetooth-tester": {
    title: "Bluetooth LE Tester – Read and Write GATT Data Online",
    intro:
      "Connect to a Bluetooth Low Energy device from your browser and look at its services and characteristics. You can read values, receive notifications, and send data as hex, text, Base64, or decimal bytes. It is meant for people who build or test BLE devices.",
    steps: [
      "Open the page in Chrome, Edge, or Opera on a computer or Android device, and turn on Bluetooth.",
      "Under Optional services, list the UUID of every service you want to use.",
      "Select Connect and choose your device.",
      "Select Read or Notify next to a characteristic, or choose a writable one and select Send.",
    ],
    faq: [
      {
        question: "Why can I not see my device's service?",
        answer: "Browsers show only services that you list before connecting. Disconnect, add the service UUID under Optional services, and connect again.",
      },
      {
        question: "Can I test Bluetooth headphones or speakers?",
        answer: "Usually not. Their audio uses classic Bluetooth, and web pages can access only Bluetooth Low Energy services.",
      },
      {
        question: "Does Web Bluetooth work on iPhone?",
        answer: "No. Safari and the other common browsers on iPhone and iPad do not support it. Firefox does not support it either.",
      },
      {
        question: "Why does my device not appear in the list?",
        answer: "Make sure it is on, close by, and ready to connect. Many devices stop advertising while they are connected to a phone or another computer.",
      },
    ],
  },
  "clipboard-inspector": {
    title: "Clipboard Inspector – See What Is on Your Clipboard",
    intro:
      "See everything your last copy placed on the clipboard. One copy can hold several formats, such as plain text and HTML. The tool shows each format with its size, the HTML source, and the dimensions of images.",
    steps: [
      "Copy something in any app.",
      "Select Read Clipboard and allow access if the browser asks.",
      "Choose a format to see its content.",
      "Copy something else and read again to compare. The last 20 readings are kept until you leave the page.",
    ],
    faq: [
      {
        question: "Why does pasted text keep its formatting?",
        answer: "Many apps copy both plain text and HTML. The app you paste into chooses the HTML version. To paste only the text, use Ctrl+Shift+V, or Command+Shift+V on a Mac, in apps that support it.",
      },
      {
        question: "Can it show my clipboard history?",
        answer: "No. A web page can read only the current content. On Windows, press Windows+V to use the system clipboard history.",
      },
      {
        question: "Why are some formats missing?",
        answer: "Browsers share only a few formats, mainly plain text, HTML, and PNG images. Formats that belong to one app are usually hidden.",
      },
      {
        question: "Is my clipboard uploaded?",
        answer: "No. The content is read and shown in your browser. If copied HTML links to pictures on the web, the preview may load them from their original site.",
      },
    ],
  },
  "color-vision-tester": {
    title: "Color Vision Test – Red-Green and Blue-Yellow Check",
    intro:
      "Try number plates, color matching, and hue ordering to see which colors are harder for you to tell apart. The complete check has 21 tasks and no time limit. It is an educational exercise, not a medical test.",
    steps: [
      "Turn off night mode and color filters, and use even lighting.",
      "Choose the complete check or one type of exercise.",
      "Answer each task. Choose Can't distinguish if you cannot see a difference.",
      "Read the results for red-green and blue-yellow tasks.",
    ],
    faq: [
      {
        question: "Can an online test diagnose color blindness?",
        answer: "No. Screen colors, lighting, and browser settings affect the result. An optometrist or eye doctor can do a validated test.",
      },
      {
        question: "What is the most common type of color blindness?",
        answer: "Red-green color vision deficiency is the most common. It affects about 1 in 12 men and 1 in 200 women of Northern European descent.",
      },
      {
        question: "Can this test tell protan and deutan apart?",
        answer: "No. Both make red and green harder to tell apart, and these exercises cannot separate them.",
      },
    ],
  },
  "dead-pixel-tester": {
    title: "Dead Pixel Test – Check Your Screen for Stuck Pixels",
    intro:
      "Fill your screen with a solid color to find pixels that do not work. You can choose from 12 colors, and use patterns and gradients to look for uneven areas or banding.",
    steps: [
      "Clean the screen so that dust does not look like a bad pixel.",
      "Choose a color and select Start Fullscreen Test.",
      "Press the left or right arrow key to change the color, and the up or down key to change the pattern.",
      "Press Esc to exit. On a touch screen, double-tap.",
    ],
    faq: [
      {
        question: "What is the difference between a dead pixel and a stuck pixel?",
        answer: "A dead pixel stays black on every color. A stuck pixel keeps showing one color, such as red or green, and is easiest to see on a black screen.",
      },
      {
        question: "Can a dead pixel be fixed?",
        answer: "A dead pixel usually cannot be repaired. A stuck pixel sometimes recovers on its own or after quickly changing colors, but there is no guarantee.",
      },
      {
        question: "Does the warranty cover dead pixels?",
        answer: "It depends on the maker. Many replace a screen only when it has more than a set number of bad pixels, so check the policy for your model.",
      },
    ],
  },
  "sensors-tester": {
    title: "Phone Sensor Test – GPS, Gyroscope & Accelerometer",
    intro:
      "See live data from your phone's location, orientation, and motion sensors. The page shows coordinates and accuracy, the tilt of the device, acceleration, and rotation speed. An ambient light reading is available in the few browsers that support it.",
    steps: [
      "Open the page on a phone or tablet.",
      "Select Start watching to see your location, and allow access.",
      "On iPhone, select Grant permission under Device Motion first, then under Device Orientation.",
      "Tilt and move the device and check that the numbers change.",
    ],
    faq: [
      {
        question: "How do I know if my gyroscope works?",
        answer: "Rotate the phone and watch the rotation rate under Device Motion. The values should change as you turn it and return close to zero when it lies still.",
      },
      {
        question: "Why is my location inaccurate?",
        answer: "Without GPS, the browser estimates your location from Wi-Fi or your network, which can be far off. Go outside, and check that precise location is allowed for the browser.",
      },
      {
        question: "Why does nothing happen on my computer?",
        answer: "Most computers have no motion sensors, so there is no data to show. Location can still work.",
      },
      {
        question: "Is my location sent to this site?",
        answer: "No. The coordinates stay on the page. Your browser or system may use an online service to find your location, and the OpenStreetMap link sends the coordinates only if you open it.",
      },
    ],
  },
  "browser-info": {
    title: "What Browser and Hardware Do I Have? – Device Info",
    intro:
      "See what your browser tells websites about your device. The report covers the browser and system version, processor threads, approximate memory, graphics card, screen, storage, and supported web features. No permissions are requested.",
    steps: [
      "Select Scan hardware.",
      "Read the summary and the detailed sections.",
      "Select Copy report to share the details, for example with a support team.",
    ],
    faq: [
      {
        question: "Why does it show less RAM than I have?",
        answer: "Browsers round and limit this number to protect your privacy. Many report no more than 8 GB, and Firefox and Safari do not report memory at all.",
      },
      {
        question: "Can a website see my exact CPU model?",
        answer: "No. A browser shares the number of logical processors and sometimes the architecture, but not the model name.",
      },
      {
        question: "Can websites use this information to identify me?",
        answer: "Yes. Combining many small details can make a browser recognizable, which is called fingerprinting. This page reads the details only to show them to you.",
      },
      {
        question: "What is a user agent?",
        answer: "It is a line of text that a browser sends with each request to describe itself. It can contain old or fixed values, so it is not always accurate.",
      },
    ],
  },
  "input-tester": {
    title: "Keyboard & Gamepad Tester – Check Keys, Buttons & Sticks",
    intro:
      "Press a key to see whether it works and which key, code, and keyCode values the browser receives. On the Gamepad tab, you can test the buttons, triggers, and sticks of a controller.",
    steps: [
      "On the Keyboard tab, press a key and read its values.",
      "Check the history to see the last 20 key presses.",
      "To test a controller, open the Gamepad tab, connect it, and press any button.",
      "Move the sticks and press the triggers to see their values.",
    ],
    faq: [
      {
        question: "How do I check for stick drift?",
        answer: "Let go of the sticks and look at their X and Y values. A value close to 0 is normal. If it stays clearly away from 0, such as 0.15, the stick has drift.",
      },
      {
        question: "Why is my controller not detected?",
        answer: "Browsers hide a controller until you press a button. Press one while this page is open. If it still does not appear, reconnect the controller and close other apps that use it.",
      },
      {
        question: "What is the difference between key and code?",
        answer: "The key value is the character you get, so it depends on your keyboard layout. The code value is the physical key. keyCode is deprecated and should not be used in new code.",
      },
      {
        question: "Why do some keys not show up?",
        answer: "The system or keyboard handles some keys itself, such as Fn, Print Screen, or system shortcuts, so the browser may never receive them.",
      },
    ],
  },
  "microphone-tester": {
    title: "Microphone Test – Check Your Mic Online",
    intro:
      "Check that your microphone works before a call. You can see the volume, waveform, and frequency spectrum live, and record a clip of up to 10 seconds to hear how you sound.",
    steps: [
      "Select Start Listening and allow access to the microphone.",
      "Speak and watch the volume bar move.",
      "Select Record Clip, say something, and select Stop Recording.",
      "Play the clip. To test another microphone, stop, choose it from the list, and start again.",
    ],
    faq: [
      {
        question: "Why is my microphone not working?",
        answer: "Check that the right microphone is selected, that it is not muted, and that access is allowed for the browser in your system settings and for this site in the browser.",
      },
      {
        question: "Why is my microphone so quiet?",
        answer: "Raise the input volume in your system's sound settings and move closer to the microphone. Also check that a headset or webcam microphone is not selected by mistake.",
      },
      {
        question: "Why do I see only one channel?",
        answer: "Most microphones record in mono, which is normal for speech.",
      },
      {
        question: "Is my voice recorded or uploaded?",
        answer: "Nothing is uploaded. A clip is recorded only when you select Record Clip, and it is lost when you leave the page.",
      },
    ],
  },
  "mouse-tester": {
    title: "Mouse Test – Check Buttons, Scroll Wheel & Double Clicks",
    intro:
      "Test the buttons and scroll wheel of your mouse and see its position, speed, and how often the browser receives movement. The event log helps you find buttons that do not respond or that click twice.",
    steps: [
      "Move the pointer into the test area.",
      "Press each button and check that its name lights up in the Buttons list.",
      "Scroll up and down and watch the scroll values.",
      "Click slowly, one click at a time, and check the event log for extra clicks.",
    ],
    faq: [
      {
        question: "How do I know if my mouse is double-clicking by itself?",
        answer: "Click once and look at the event log. If one press often creates two clicks, or the gap is under about 80 ms, the switch may be worn.",
      },
      {
        question: "Can this measure my mouse polling rate?",
        answer: "Not exactly. Browsers usually group movement and report it once per screen refresh, so a 1000 Hz mouse may show about 60 or 144 Hz. Use a desktop program for the real rate.",
      },
      {
        question: "Why do the side buttons not respond?",
        answer: "The mouse software may assign them to other actions, so the browser does not receive them as Back and Forward. Check the button settings in that software.",
      },
    ],
  },
  "multi-touch-tester": {
    title: "Multi-Touch Test – How Many Fingers Can Your Screen Detect?",
    intro:
      "Place several fingers on the screen to see how many touches it detects at the same time. Each touch shows its position, size, and force if the device reports them. The trails help you find areas that do not respond.",
    steps: [
      "Open the page on a phone, tablet, or touch laptop.",
      "Put several fingers in the test area and read Max Detected.",
      "Select Fullscreen and drag a finger across the whole screen. A gap in the trail can mean a dead area.",
      "Select Reset Max to test again.",
    ],
    faq: [
      {
        question: "How many touch points should my screen support?",
        answer: "Many phones support 5 or 10 touches at once, and many tablets support 10. Some low-cost touch screens support only 2.",
      },
      {
        question: "Why is the force always 0 or 1?",
        answer: "Most screens do not measure pressure, so they report a fixed value.",
      },
      {
        question: "Why do touches stop when I use three fingers?",
        answer: "Your phone may use three fingers for a system gesture, such as a screenshot. Turn that gesture off in the system settings during the test.",
      },
    ],
  },
  "network-speed-test": {
    title: "Internet Speed Test – Download, Upload & Latency",
    intro:
      "Measure your download speed, upload speed, and latency to a Cloudflare server. The chart shows the speed during the test, and your last 20 results are saved in this browser.",
    steps: [
      "Stop large downloads and video streams on your network.",
      "Select Start Test and wait for the three stages.",
      "Compare the results with earlier ones in the history.",
      "Repeat the test over a cable if you want to know whether Wi-Fi is the problem.",
    ],
    faq: [
      {
        question: "Why is the result lower than my internet plan?",
        answer: "Wi-Fi, other devices, a VPN, and the distance to the server all lower the result. The test also uses one connection at a time, which can show too low a speed on very fast lines.",
      },
      {
        question: "What is the difference between Mbps and MB/s?",
        answer: "Mbps is megabits per second and MB/s is megabytes per second. One byte has 8 bits, so 100 Mbps is 12.5 MB/s.",
      },
      {
        question: "How much data does the test use?",
        answer: "A full test uses up to about 50 MB. On a slow connection it stops earlier and uses less.",
      },
      {
        question: "Who can see my test?",
        answer: "The test data goes to Cloudflare, which can see your IP address. The data itself has no personal content, and the history stays in your browser.",
      },
    ],
  },
  "screen-resolution": {
    title: "What Is My Screen Resolution? – Size, DPR & Viewport",
    intro:
      "See the size of your screen and browser window, the pixel ratio, aspect ratio, and color depth. The window values update when you resize the browser.",
    steps: [
      "Set the browser zoom to 100%.",
      "Read Effective Resolution for the number of physical pixels.",
      "Read Browser Window for the size a website can use.",
      "Select Copy All to share the values.",
    ],
    faq: [
      {
        question: "Why is my screen resolution shown smaller than it is?",
        answer: "Screen Resolution is measured in CSS pixels, after display scaling. A Full HD screen at 150% scaling shows 1280 x 720. Effective Resolution multiplies this by the pixel ratio and gives 1920 x 1080.",
      },
      {
        question: "What is device pixel ratio?",
        answer: "It is the number of physical pixels used for one CSS pixel in each direction. A ratio of 2 means that each CSS pixel is drawn with 2 x 2 physical pixels.",
      },
      {
        question: "What is a viewport?",
        answer: "It is the part of the browser window that shows the page, without tabs and toolbars. Responsive websites choose their layout from its width.",
      },
    ],
  },
  "speaker-tester": {
    title: "Speaker Test – Left/Right Sound Check & Tone Generator",
    intro:
      "Check that your speakers or headphones work and that left and right are not swapped. You can play a tone from 20 to 20,000 Hz, white or pink noise, or a sweep through all frequencies.",
    steps: [
      "Set the device volume low before you start.",
      "Select Play Tone.",
      "Choose Left Only, then Right Only, and check that the sound comes from the correct side.",
      "Select Frequency Sweep to hear a 10-second sweep from low to high.",
    ],
    faq: [
      {
        question: "Why do I hear sound from both sides on Left Only?",
        answer: "The device may play in mono. Check the mono audio option in the accessibility settings. Some phones and Bluetooth speakers always mix both channels.",
      },
      {
        question: "Why can I not hear very low or high tones?",
        answer: "Small speakers cannot play deep bass, and people hear high tones less well as they get older. Many adults cannot hear above about 15,000 Hz.",
      },
      {
        question: "What is the difference between white and pink noise?",
        answer: "White noise has equal power at every frequency and sounds sharp. Pink noise has less power at high frequencies, so it sounds softer and more balanced.",
      },
    ],
  },
  "typing-speed-test": {
    title: "Typing Speed Test – Measure Your WPM and Accuracy",
    intro:
      "Find out how many words per minute you type and how accurate you are. Choose easy words, mixed words, or JavaScript code, for 15 to 120 seconds. The 10-Finger Tutorial tab has eight lessons for learning touch typing.",
    steps: [
      "Choose a mode and a duration.",
      "Select Start Typing Test. The time starts at once.",
      "Type the text shown until the time is up.",
      "Check your speed, accuracy, and errors.",
    ],
    faq: [
      {
        question: "What is a good typing speed?",
        answer: "The average is about 40 words per minute. A speed of 60 to 80 is good for office work, and more than 100 is very fast.",
      },
      {
        question: "How is WPM calculated?",
        answer: "The number of correct characters is divided by 5, the standard length of a word, and then by the time in minutes. Wrong characters do not count.",
      },
      {
        question: "Why did my accuracy drop suddenly?",
        answer: "The test compares each position in the text. If you skip or add a character, everything after it counts as wrong until you go back and fix it.",
      },
      {
        question: "How do I learn to type with ten fingers?",
        answer: "Open the 10-Finger Tutorial and start with Home Row. The keyboard picture shows the next key and the finger to use. Aim for accuracy first, because speed follows.",
      },
    ],
  },
  "vibration-tester": {
    title: "Phone Vibration Test – Check Your Vibration Motor Online",
    intro:
      "Make your phone vibrate from the browser to check that the motor works. Use a single pulse, a preset such as SOS or Heartbeat, or your own pattern. You need an Android phone with Chrome or a similar browser.",
    steps: [
      "Open the page in Chrome on an Android phone.",
      "Select Vibrate for a single pulse, or choose a preset.",
      "For your own pattern, enter times in milliseconds: on, off, on, off. Then select Play.",
      "Select Stop to end the vibration.",
    ],
    faq: [
      {
        question: "Why does my iPhone not vibrate?",
        answer: "Safari does not let websites use the vibration motor, and other browsers on iPhone have the same limit. The motor itself may work normally.",
      },
      {
        question: "Why does my Android phone not vibrate?",
        answer: "Check that vibration is on in the system settings. Silent mode, Do Not Disturb, or battery saver can also block it.",
      },
      {
        question: "Why does it say supported on my computer?",
        answer: "Desktop browsers may include the feature even though the computer has no vibration motor.",
      },
    ],
  },
  "webcam-tester": {
    title: "Webcam Test – Check Your Camera and Resolution",
    intro:
      "See a live picture from your camera and check its resolution and frame rate. The tool can also try common sizes from 160 x 120 to 4K to find out which ones your camera supports.",
    steps: [
      "Select Start and allow access to the camera.",
      "Check the picture. Under Settings, choose a resolution and frame rate.",
      "Select Probe resolutions to see which sizes your camera supports, then Use to switch to one. Stop ends the test.",
      "Select Snapshot to save a PNG picture.",
    ],
    faq: [
      {
        question: "Why is my webcam not working?",
        answer: "Check the privacy cover or camera switch, and close other apps that use the camera. Then allow camera access for the browser in the system settings and for this site in the browser.",
      },
      {
        question: "Why is the preview only 640 x 480?",
        answer: "Browsers often start with a low resolution when a page does not ask for a specific one. Choose a higher one under Settings, or use Probe resolutions to see what the camera can do.",
      },
      {
        question: "Why is my webcam picture dark or slow?",
        answer: "In low light, many cameras lower the frame rate to collect more light. Add light in front of you and test again.",
      },
      { question: "Is my video uploaded?", answer: privacyAnswer },
    ],
  },
};
