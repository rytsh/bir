import { privacyAnswer, type ToolGuide } from "./types.ts";

export const codecsGuides: Record<string, ToolGuide> = {
  aes: {
    title: "AES Encrypt and Decrypt Online – AES-256 CBC, CTR, GCM",
    intro:
      "This tool encrypts and decrypts text with AES-256 in CBC, CTR, or GCM mode. You can enter a password, which is turned into a key with PBKDF2 (SHA-256) or with the older OpenSSL / CryptoJS method, or enter a raw 256-bit key and IV in hex. After encryption it shows the salt, IV, and auth tag that you need for decryption.",
    steps: [
      "Choose the Encrypt or Decrypt tab, then pick a Mode: AES-256-CBC, AES-256-CTR, or AES-256-GCM.",
      "Under Key Input, choose Password (PBKDF2), Password (OpenSSL / CryptoJS), or Raw Key + IV, and enter the passphrase or key.",
      "Enter your text, choose Base64 or Hex as the Output, and click Encrypt.",
      "Save the values under Generated Parameters together with the ciphertext.",
      "To decrypt, use the same mode, key input, and iteration count, paste the ciphertext and the saved values, and click Decrypt.",
    ],
    faq: [
      {
        question: "Which AES mode should I use: CBC, CTR, or GCM?",
        answer:
          "Use GCM for new work. It encrypts the data and also detects changes to it. CBC and CTR only encrypt, so they need a separate integrity check such as an HMAC. With GCM and CTR, never use the same key and IV for two different messages.",
      },
      {
        question: "How do I decrypt the CryptoJS or OpenSSL output with openssl?",
        answer:
          "Use AES-256-CBC with the Password (OpenSSL / CryptoJS) option. The key is derived with MD5, so tell OpenSSL to do the same: openssl enc -d -aes-256-cbc -md md5 -a -A -in file.txt. This derivation is weak by current standards, so use it only for compatibility.",
      },
      {
        question: "Why does AES decryption fail?",
        answer:
          "Usually one value is different from the one used for encryption: the mode, passphrase, iteration count, salt, IV, or auth tag. In GCM mode the Additional Authenticated Data must match too. Also check that the ciphertext was copied in full, and set Input to Base64 or Hex if the format was not detected. For CTR text made with CryptoJS, or with this tool before 2027, turn on Remove padding.",
      },
      { question: "Is my text or password uploaded?", answer: privacyAnswer },
    ],
  },
  "basic-auth": {
    title: "Basic Auth Header Generator and Decoder",
    intro:
      "This tool builds the value of an HTTP Basic Authentication header from a username and password, and decodes an existing value back to both parts. The result updates as you type and includes the Basic prefix. Text is encoded as UTF-8, so non-English characters work too.",
    steps: [
      "Choose Encode and type the username and password.",
      "Click Copy to copy the value, for example Basic dXNlcjpwYXNz, and use it in the Authorization header.",
      "To read an existing value, choose Decode and paste it with or without the Basic prefix.",
      "Use Swap to Encode if you want to edit the decoded username or password.",
    ],
    faq: [
      {
        question: "How do I create a Basic Auth header?",
        answer:
          "Join the username and password with a colon, encode the result as Base64, and put Basic and a space in front. For user and pass the full header is Authorization: Basic dXNlcjpwYXNz.",
      },
      {
        question: "Is Basic Authentication secure?",
        answer:
          "Base64 is not encryption, so anyone who sees the header can read the password. Basic Auth should only be used over HTTPS, which encrypts the header in transit.",
      },
      {
        question: "Can a username or password contain a colon?",
        answer:
          "The password can, but the username cannot. The first colon separates the two parts, and everything after it is the password.",
      },
      { question: "Are my credentials sent to a server?", answer: privacyAnswer },
    ],
  },
  "hex-viewer": {
    title: "Online Hex Viewer – Hex Dump and Binary File Compare",
    intro:
      "Hex Viewer shows the bytes of text, a file, or Base64 data as a hex dump with offsets and a character column. You can search for hex bytes or text, and copy the dump or the plain hex string. Compare Mode puts two inputs side by side and highlights every byte that differs.",
    steps: [
      "Set Input to Text, File, or Base64, then enter the data or choose a file.",
      "Set Columns to 8, 16, or 32 bytes per row, and turn Offset, ASCII, and Uppercase on or off.",
      "In the Pretty view, type hex bytes such as 48 65 6c or text in the search box and use Prev and Next. The Raw view shows one hex string.",
      "To compare two files, turn on Compare Mode, load File A and File B, and step through the differences. Only Differences hides rows that match.",
    ],
    faq: [
      {
        question: "How do I view a file in hex?",
        answer:
          "Set Input to File and choose the file. The dump appears right away, with the offset on the left, the bytes in the middle, and the characters on the right.",
      },
      {
        question: "Can I edit bytes with this tool?",
        answer: "No. It is a viewer and compare tool only. To change bytes in a file you need a hex editor.",
      },
      {
        question: "How do I compare two binary files?",
        answer:
          "Turn on Compare Mode and choose a file on each side. Bytes at the same offset are compared, so if one file has an extra byte near the start, almost everything after it is shown as different.",
      },
      { question: "Are my files uploaded?", answer: privacyAnswer },
    ],
  },
  "html-encoder": {
    title: "HTML Entity Encoder and Decoder Online",
    intro:
      "This tool converts the characters that have a special meaning in HTML into entities, and turns entities back into text. Encoding replaces &, <, >, double quotes, and single quotes. An option also writes non-ASCII characters, such as accented letters, as numeric entities.",
    steps: [
      "Choose Encode or Decode.",
      "Type or paste your text on the left. The result appears on the right as you type.",
      "When encoding, turn on Encode all non-ASCII characters if the output must be plain ASCII.",
      "Click Copy to copy the result, or Swap to use it as the new input.",
    ],
    faq: [
      {
        question: "Which characters must be escaped in HTML?",
        answer:
          "In text, escape & as &amp; and < as &lt;. Inside attribute values, also escape the quote character that surrounds the value. Escaping > is not strictly needed in most places, but it is common practice.",
      },
      {
        question: "Does HTML encoding prevent XSS?",
        answer:
          "It prevents it when untrusted text is placed in normal HTML content or in a quoted attribute. It is not enough inside script blocks, style blocks, event handler attributes, or URLs, which need their own handling.",
      },
      {
        question: "Which HTML entities can it decode?",
        answer:
          "It decodes &amp;, &lt;, &gt;, &quot;, &apos;, &nbsp;, other named entities such as &copy; and &eacute;, and numeric entities such as &#233; and &#xE9;. Each entity is decoded once, so &amp;lt; becomes &lt;.",
      },
      { question: "Is my text uploaded?", answer: privacyAnswer },
    ],
  },
  morse: {
    title: "Morse Code Translator – Text to Morse with Sound and Light",
    intro:
      "This translator converts text to Morse code and Morse code back to text. It can play the code as sound, as a full-screen flash, or both. It can also listen through your microphone, or let you tap Morse with the space bar, and show the letters it detects.",
    steps: [
      "Choose Text to Morse or Morse to Text and enter your message. In Morse, put a space between letters and / between words.",
      "Pick Flash, Sound, or Both and click Play. Speed goes from 0.5x to 3x and Tone from 400 to 1000 Hz.",
      "To decode a signal, go to Listen to Morse Code, choose Microphone and click Listen, or choose Keyboard and click Start Keyboard.",
      "If detection is wrong, change Sensitivity or open Timing Settings.",
      "Click a code in the reference tables to hear one character.",
    ],
    faq: [
      {
        question: "What is SOS in Morse code?",
        answer:
          "SOS is ... --- ... (three dots, three dashes, three dots). As a distress signal it is sent as one unit, without the usual gaps between letters.",
      },
      {
        question: "How long are dots, dashes, and gaps in Morse code?",
        answer:
          "A dash is three times as long as a dot. The gap inside a letter is one dot, the gap between letters is three dots, and the gap between words is seven dots.",
      },
      {
        question: "Which characters are supported?",
        answer:
          "The letters A to Z, the digits 0 to 9, and common punctuation such as period, comma, question mark, slash, and @. Characters without a code in the tables, such as accented letters, are left out of the result.",
      },
      {
        question: "Is the microphone audio uploaded?",
        answer: "No. The sound is analyzed in your browser and is not recorded or sent to a server.",
      },
    ],
  },
  pgp: {
    title: "PGP Encrypt, Decrypt, Sign and Verify Online",
    intro:
      "This tool creates PGP key pairs, encrypts and decrypts text messages, and signs and verifies text. It uses OpenPGP.js, and keys and messages are in the usual ASCII-armored format, so they can be used with GnuPG and other OpenPGP software.",
    steps: [
      "In Generate Keys, enter a name or email, choose ECC (Curve25519), RSA 2048, or RSA 4096, set an optional passphrase, and click Generate Key Pair.",
      "Copy both keys and store the private key in a safe place. The page does not save them.",
      "In Encrypt, paste the recipient's public key and your message. In Decrypt, paste your private key, its passphrase, and the encrypted message.",
      "In Sign, sign a message with your private key. In Verify, check a signed message with the signer's public key.",
    ],
    faq: [
      {
        question: "Which key do I use to encrypt a PGP message?",
        answer:
          "Use the recipient's public key. Only the matching private key can decrypt the message. For signing it is the other way around: you sign with your private key and others verify with your public key.",
      },
      {
        question: "Should I choose ECC or RSA for a PGP key?",
        answer:
          "ECC with Curve25519 is a good default: the keys are short and fast. Choose RSA 4096 if you need to work with old software that does not support Curve25519.",
      },
      {
        question: "Can I encrypt or sign files?",
        answer:
          "No, only text. The Sign tab makes cleartext signatures, and the Verify tab reads the same format, which starts with BEGIN PGP SIGNED MESSAGE. Detached signatures are not supported.",
      },
      { question: "Are my private keys uploaded?", answer: privacyAnswer },
    ],
  },
  steganography: {
    title: "Image Steganography – Hide Text or Files in a PNG",
    intro:
      "This tool hides a text message or a file inside an image by changing the lowest bits of its pixels, and reads it back later. You can choose how many bits to use per channel, which color channels to use, and whether to encrypt the data with a password. It shows how much the image can hold and a view of the changed pixels.",
    steps: [
      "Choose Hide and pick a cover image. A photo without transparent areas works best.",
      "Enter a Text message or choose a File, and check that it fits the capacity shown.",
      "Set Bits / channel (1 to 4) and Channels, and turn on Encrypt with password if you want encryption.",
      "Click Hide & download, and the PNG is downloaded. Download PNG saves it again.",
      "To read it, choose Reveal, pick the PNG, use the same bits, channels, and password, and click Reveal.",
    ],
    faq: [
      {
        question: "How does LSB steganography work?",
        answer:
          "Each pixel stores its colors as numbers from 0 to 255. LSB (least significant bit) steganography replaces the lowest bit or bits of those numbers with the hidden data. With one bit per channel, a color changes by at most 1, which the eye cannot see.",
      },
      {
        question: "How much data can I hide in an image?",
        answer:
          "Multiply width, height, channels, and bits per channel, then divide by 8 to get bytes. A 1000×1000 image with R, G, and B at 1 bit holds about 375,000 bytes, less a small header. More bits hold more data but make the change easier to see.",
      },
      {
        question: "Why can't I read the hidden message?",
        answer:
          "The bits per channel and the channels must be the same as when you hid the data. The message is also lost if the image was resized, edited, or saved as JPEG. Many chat apps and social networks do this when you upload a picture, so send the PNG as a file.",
      },
      { question: "Are my images uploaded?", answer: privacyAnswer },
    ],
  },
  "url-encoder": {
    title: "URL Encoder and Decoder – Percent Encoding Online",
    intro:
      "This tool percent-encodes text for use in URLs and decodes it back. The URL mode encodes a whole address and keeps characters such as :, /, ?, and & as they are. The Component mode also encodes those characters, which is what you need for a single query parameter value.",
    steps: [
      "Choose Encode or Decode.",
      "When encoding, pick URL for a complete address or Component for one value inside it.",
      "Type or paste the text on the left. The result appears on the right as you type.",
      "Click Copy to copy the result, or Swap to use it as the new input.",
    ],
    faq: [
      {
        question: "What is the difference between encodeURI and encodeURIComponent?",
        answer:
          "encodeURI is for a whole URL and leaves separators like / ? & = and # alone. encodeURIComponent is for one part, such as a parameter value, and encodes those too. In this tool they are the URL and Component modes.",
      },
      {
        question: "What does %20 mean in a URL?",
        answer:
          "%20 is an encoded space. Percent encoding writes each byte as % and two hex digits, and a space is byte 20 in hex.",
      },
      {
        question: "Why is a space sometimes a plus sign?",
        answer:
          "HTML forms encode spaces in query strings as +. This tool uses %20 when encoding and keeps + as a plus sign when decoding, so replace + with a space yourself if the text came from a form.",
      },
      {
        question: "Why do I get a \"URI malformed\" error?",
        answer:
          "The input has a % that is not followed by two hex digits, or the bytes are not valid UTF-8. A literal percent sign must be written as %25.",
      },
    ],
  },
  luhn: {
    title: "IBAN, TCKN, VKN & Card Number Checker – with Test Numbers",
    intro:
      "Check the format and check digits of card numbers, IBANs, Turkish identity numbers (TCKN), Turkish tax numbers (VKN), and IMEIs. The tool detects the type, explains what is wrong, and shows the correct check digits. It can also make random test numbers for software tests.",
    steps: [
      "Paste a number, or several numbers on separate lines.",
      "Leave the type on Detect, or choose it.",
      "Read the result. For a wrong number you see the check digits it should have.",
      "Select Add test number to get a valid number for your tests.",
    ],
    faq: [
      { question: "How is a TC identity number (TCKN) checked?", answer: "It has 11 digits and does not start with 0. The 10th digit is calculated from the first nine, and the 11th digit is the last digit of the sum of the first ten." },
      { question: "How is an IBAN checked?", answer: "Each country has a fixed length. The first four characters are moved to the end, letters become numbers, and the result divided by 97 must leave 1." },
      { question: "Does valid mean that the card, account, or person exists?", answer: "No. It only means that the number is well formed. Only the bank or the authority can confirm that it exists." },
      { question: "Are the numbers uploaded?", answer: privacyAnswer },
    ],
  },
  "asn1-viewer": {
    title: "ASN.1 Decoder Online – View DER, BER, and PEM as a Tree",
    intro:
      "ASN.1 Viewer shows the structure inside certificates, keys, signatures, and other DER, BER, or PEM data. Object identifiers get readable names, and structures inside octet and bit strings are opened for you.",
    steps: [
      "Paste PEM, Base64, or hex, or open a file.",
      "Open and close the branches of the tree.",
      "Select an element to see its offset, length, and bytes.",
      "Copy the structure as text or one element as hex.",
    ],
    faq: [
      { question: "What is the difference between DER and PEM?", answer: "DER is the binary form. PEM is the same data as Base64 text between BEGIN and END lines." },
      { question: "Can it open password-protected keys?", answer: "It shows the outer structure of PKCS#8 and PKCS#12 files, including the encryption settings. The encrypted content stays encrypted." },
      { question: "Is it safe to paste a private key?", answer: "The data is decoded in your browser and is not uploaded. Still, avoid pasting production keys into any website when you do not have to." },
    ],
  },
};
