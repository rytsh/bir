import { privacyAnswer, type ToolGuide } from "./types.ts";

export const partyGuides: Record<string, ToolGuide> = {
  camera: {
    title: "Online Camera – Take Photos and Record Webcam Video",
    intro:
      "Take a photo or record a video with your webcam or phone camera. You can choose the camera and microphone, record with or without sound, and pause a recording. If your camera and browser allow it, you can also set the focus.",
    steps: [
      "Select Start Camera and allow access when the browser asks.",
      "Choose the camera, microphone, and other settings.",
      "Select Take Photo to download a PNG, or Start Recording to record a video.",
      "Select Stop Recording, watch the result, and select Download Recording.",
    ],
    faq: [
      {
        question: "Why does the camera not start?",
        answer: "Check that camera access is allowed for this site in the browser and in your system settings. Close other apps that may be using the camera, such as a video call.",
      },
      {
        question: "Which video format is used?",
        answer: "The recording is WebM when the browser supports it, and MP4 otherwise. Photos are PNG files.",
      },
      {
        question: "Why is my photo mirrored?",
        answer: "Mirror preview is on by default and also applies to photos. Turn it off to save the photo as others see you. Recorded videos are not mirrored.",
      },
      {
        question: "Are my photos and videos uploaded?",
        answer: "No. They are created in your browser and stay on your device. A recording is lost if you leave the page without downloading it.",
      },
    ],
  },
  "coin-flipper": {
    title: "Coin Flip – Heads or Tails Online",
    intro:
      "Flip a virtual coin to get heads or tails. Both sides have the same chance. The page counts your results and keeps a history of the last 50 flips.",
    steps: [
      "Select the coin to flip it.",
      "Read the result below the coin.",
      "Use the fullscreen button to show the coin to a group.",
      "Select Clear to reset the history and counts.",
    ],
    faq: [
      {
        question: "Is this coin flip really 50/50?",
        answer: "Yes. Each result comes from the browser's cryptographic random generator, with an equal chance for heads and tails.",
      },
      {
        question: "Is tails more likely after several heads in a row?",
        answer: "No. Each flip is independent, so the chance is always 50%. Long runs of one side are normal in random results.",
      },
      {
        question: "What is the chance of five heads in a row?",
        answer: "It is 1 in 32, or about 3.1%. Multiply 1/2 by itself once for each flip.",
      },
    ],
  },
  "dice-roller": {
    title: "Dice Roller – D4, D6, D8, D10, D12, D20 & D100",
    intro:
      "Roll one or more dice for board games and role-playing games. Presets include D20, 2D6, advantage, disadvantage, 4D6 drop lowest, Fate dice, and a full D&D set. You can also build your own mix of dice and give each die a color.",
    steps: [
      "Choose a preset, or select + Add Die to add your own dice.",
      "Select a die to change its type, count, or color.",
      "Select ROLL and read the total.",
      "Set Cooldown to 0 if you do not want to wait between rolls.",
    ],
    faq: [
      {
        question: "Are the dice rolls fair?",
        answer: "Yes. The numbers come from the browser's cryptographic random generator, and each side of a die has the same chance.",
      },
      {
        question: "What does 2D6 mean?",
        answer: "The first number is how many dice you roll and the second is how many sides they have. 2D6 means two six-sided dice, with a total from 2 to 12.",
      },
      {
        question: "How does advantage work in D&D?",
        answer: "Roll two D20 dice and use the higher number. With disadvantage, use the lower one. The Advantage and Disadvantage presets do this for you.",
      },
      {
        question: "How do I roll ability scores for D&D?",
        answer: "Choose 4D6 Drop Lowest and roll six times. Each result is the sum of the three highest dice.",
      },
    ],
  },
  hangman: {
    title: "Hangman Online – Play Alone or with a Secret Word",
    intro:
      "Guess the word letter by letter before you make six mistakes. Play with random words in English, Turkish, Dutch, German, French, Spanish, or Italian, or enter a secret word for a friend to guess.",
    steps: [
      "Choose a language and a category, then select New Game.",
      "To play with a friend, choose Secret word, enter a word and an optional hint, and select Start.",
      "Guess letters with your keyboard or the buttons on the screen.",
      "Select Give up & reveal to see the word.",
    ],
    faq: [
      {
        question: "What letters should I guess first in hangman?",
        answer: "In English, start with common letters such as E, A, R, I, O, and T. The vowels help you see the shape of the word.",
      },
      {
        question: "How many wrong guesses are allowed?",
        answer: "The game ends at the sixth wrong guess. Correct guesses do not cost a life.",
      },
      {
        question: "Can the secret word be a phrase?",
        answer: "Yes. Spaces and punctuation are shown from the start, and players only guess the letters. The word is hidden while you type it.",
      },
    ],
  },
  "meme-generator": {
    title: "Meme Generator – Add Text to Popular Memes or Your Image",
    intro:
      "Make a meme from more than 140 templates, a blank background, or your own image. Add as many text boxes as you need, drag them into place, and change the font, size, and colors. Download the result as PNG or copy it.",
    steps: [
      "Search for a template, or select Upload image.",
      "Select a text box and type your text.",
      "Drag the text on the image to move it, and set its size and colors.",
      "Select Download PNG or Copy image.",
    ],
    faq: [
      {
        question: "What font is used in memes?",
        answer: "The classic meme font is Impact, in white capital letters with a black outline. It is the default here. If your device does not have Impact, the browser uses another font.",
      },
      {
        question: "Is there a watermark?",
        answer: "No. The downloaded image contains only the picture and your text.",
      },
      {
        question: "Why does my image URL not load?",
        answer: "Many websites do not allow other sites to use their images. Download the image and upload it here instead.",
      },
      {
        question: "Is my image uploaded?",
        answer: "No. Your own image and text stay in your browser. Template pictures are downloaded from memegen.link and imgflip.com, so those sites can see your IP address.",
      },
    ],
  },
  "name-picker": {
    title: "Random Name Picker – Spin the Wheel for Raffles & Classes",
    intro:
      "Put names on a wheel and spin it to pick one at random. You can add prizes, remove winners from the wheel, and see a list of winners. It works for raffles, classrooms, and team decisions.",
    steps: [
      "Enter one name per line.",
      "Add prizes if you need them, one per line. The prize on the last line is given first.",
      "Select SPIN.",
      "Choose Remove from list, Keep in list, or Retry. Retry does not record the winner.",
    ],
    faq: [
      {
        question: "Is the wheel fair?",
        answer: "Yes. Every line gets a slice of the same size, and the stopping point comes from the browser's cryptographic random generator. The speed settings change only how the spin looks.",
      },
      {
        question: "How do I give someone more chances?",
        answer: "Enter the name on several lines. Each line adds one slice. If that person wins and you select Remove from list, all of their lines are removed.",
      },
      {
        question: "Are the names saved?",
        answer: "No. The names, prizes, and winners are lost when you reload the page. Keep a copy of your list.",
      },
      { question: "Are the names uploaded?", answer: privacyAnswer },
    ],
  },
  "team-splitter": {
    title: "Random Team Generator – Split a List into Fair Teams",
    intro:
      "Divide a list of people into random teams. Choose the number of teams or the size of each team. You can balance teams by skill, keep people together or apart, and copy or download the result as text, CSV, or JSON.",
    steps: [
      "Enter one person per line. Add a skill weight if needed, such as Jack | 2.",
      "Choose Fixed teams or Fixed team size and set the number.",
      "Open Constraints to list pairs to keep together or apart.",
      "Select a name to lock that person to a team, then select Reshuffle to mix the others.",
    ],
    faq: [
      {
        question: "How do I make balanced teams by skill?",
        answer: "Give each person a number after a vertical bar, such as Ana | 3, and turn on Balance by weight. The strongest people are placed first, each on the team with the lowest total. Teams can then have different sizes.",
      },
      {
        question: "What happens if the people do not divide evenly?",
        answer: "Some teams get one person fewer. For example, 10 people with a team size of 4 become teams of 4, 3, and 3.",
      },
      {
        question: "Can I get the same teams again?",
        answer: "Yes. Turn on Use seed and enter any text. The same list, settings, and seed give the same teams.",
      },
      { question: "Are the names uploaded?", answer: privacyAnswer },
    ],
  },
  "tournament-bracket": {
    title: "Tournament Bracket Generator – Knockout & Round Robin",
    intro:
      "Create a single-elimination bracket or a round-robin schedule from a list of players or teams. Enter scores to move winners forward. Round-robin tournaments also have a standings table.",
    steps: [
      "Enter one player or team per line.",
      "Choose the format and the seeding: As entered or Random.",
      "Select Generate.",
      "Enter both scores of each match. The higher score wins and moves to the next round.",
    ],
    faq: [
      {
        question: "What if the number of players is not 4, 8, or 16?",
        answer: "The empty places become byes, which go to the names at the end of the list. If a player still has no opponent in a later round, enter 1 and 0 as the scores to move that player on.",
      },
      {
        question: "How many matches does a tournament have?",
        answer: "Single elimination needs one match fewer than the number of players, so 8 players need 7 matches. In a round robin, everyone plays everyone once: 8 players need 28 matches.",
      },
      {
        question: "Does it support double elimination?",
        answer: "Not fully. The Double elimination option shows only the winners bracket. There is no losers bracket.",
      },
      {
        question: "How are round-robin points counted?",
        answer: "A win gives 3 points and a loss gives 0. Equal scores are not counted as a result, so a draw gives no points.",
      },
    ],
  },
};
