import { privacyAnswer, type ToolGuide } from "./types.ts";

export const generatorsGuides: Record<string, ToolGuide> = {
  "argon2-scrypt": {
    title: "Argon2 and scrypt Hash Generator and Argon2 Verifier",
    intro:
      "This tool hashes passwords with Argon2id, Argon2i, Argon2d, or scrypt. You can set the memory, iterations, parallelism, hash length, and salt yourself or start from the Light, OWASP 2023, or Strong profile. It shows how long each hash took and can check a password against an existing Argon2 hash.",
    steps: [
      "Choose the algorithm and keep Mode on Hash.",
      "Click a Profile, or set the values under Parameters yourself.",
      "Enter the password and choose a Random, UTF-8, or Hex salt.",
      "Pick the Output format and click Hash. The result and the time in milliseconds appear below.",
      "To check a password, switch Mode to Verify, enter the password and an encoded $argon2 hash, and click Verify.",
    ],
    faq: [
      {
        question: "What is the difference between Argon2id, Argon2i, and Argon2d?",
        answer:
          "Argon2d gives the strongest protection against GPU cracking but can leak information through timing. Argon2i avoids that leak but is weaker against cracking. Argon2id combines both and is the recommended choice for passwords.",
      },
      {
        question: "What Argon2id parameters does OWASP recommend?",
        answer:
          "OWASP lists 19 MiB of memory (m=19456), 2 iterations (t=2), and parallelism 1 (p=1) as a minimum setting for Argon2id. The OWASP 2023 profile fills in these values. For scrypt it uses N=2^17, r=8, p=1.",
      },
      {
        question: "Can I verify a scrypt hash?",
        answer:
          "Not directly. Verify mode works only with Argon2. For scrypt, hash the password again with the same salt and parameters and compare the two results.",
      },
      { question: "Is my password uploaded?", answer: privacyAnswer },
    ],
  },
  "barcode-generator": {
    title: "Barcode and QR Code Generator, Scanner and WiFi QR",
    intro:
      "This tool creates QR codes and 19 other barcode types, including Data Matrix, PDF417, Code 128, EAN-13, and UPC-A. It has a separate tab for WiFi QR codes and a reader that scans from an image, your camera, or your screen. It can also send a file to another device as a stream of changing QR codes, with no network connection between the two.",
    steps: [
      "In Barcode / QR, choose a Barcode Type and enter the Content. In WiFi QR, enter the network name, security type, and password.",
      "Choose PNG, SVG, or ASCII, and set colors, scale, and frame style. QR codes also have an Error Correction level.",
      "Click Download or Copy.",
      "To read a code, open QR Reader and choose Upload, Camera, or Screen.",
      "To send a file, open File Transfer, choose a file, and click Start Broadcasting. On the other device, open QR Reader and choose Receive File.",
    ],
    faq: [
      {
        question: "Do the QR codes expire?",
        answer:
          "No. The content is stored in the code itself and does not go through a redirect service, so it works for as long as the content is valid. For the same reason you cannot change the content after printing.",
      },
      {
        question: "How do I make a QR code for my WiFi?",
        answer:
          "Open WiFi QR, type the network name exactly as it is, choose the security type, and enter the password. Phones that support WiFi QR codes offer to join when they scan it. Anyone who scans the code can also read the password.",
      },
      {
        question: "Which QR error correction level should I use?",
        answer:
          "Medium (15%) is fine for most uses. Choose Quartile or High if the code may get dirty or damaged. Higher levels make the code denser, so print it larger.",
      },
      {
        question: "Why does my EAN-13 or UPC-A barcode show an error?",
        answer:
          "These types accept only a fixed number of digits. EAN-13 needs 12 digits, or 13 with a correct check digit. UPC-A needs 11, or 12 with a correct check digit. If you leave out the check digit, it is added for you.",
      },
    ],
  },
  "bcrypt-generator": {
    title: "Bcrypt Hash Generator, Checker and htpasswd Generator",
    intro:
      "This tool hashes a password with bcrypt and checks whether a password matches an existing hash. It can also write the result as an htpasswd line for Apache or Nginx. The older Apache MD5 format ($apr1$) is available for systems that still need it.",
    steps: [
      "In the Generate tab, choose bcrypt or Apache MD5, and choose Hash only or htpasswd (username:hash).",
      "For bcrypt, set Salt Rounds. The default is 10.",
      "Enter the password, and a username for htpasswd, then click Generate Hash and copy the result.",
      "To check a password, open Validate, enter the plain text and the hash or the full htpasswd line, and click Validate.",
    ],
    faq: [
      {
        question: "How many bcrypt rounds should I use?",
        answer:
          "Use at least 10, and 12 if your server is fast enough. Each extra round doubles the work: 10 means 1,024 iterations and 12 means 4,096. Very high values can keep the page busy for minutes or longer.",
      },
      {
        question: "Can a bcrypt hash be decrypted?",
        answer:
          "No. Bcrypt is a one-way hash. You can only test whether a password matches, which is what the Validate tab does.",
      },
      {
        question: "Why is the bcrypt hash different every time?",
        answer:
          "Each hash uses a new random salt, and the salt is stored inside the hash. That is why two different hashes can both match the same password.",
      },
      {
        question: "What is the difference between $2a$, $2b$, and $2y$?",
        answer:
          "They are version labels for the same algorithm, added after bugs in older implementations were fixed. This tool creates $2b$ hashes. If a server accepts only $2y$, you can change the prefix from $2b$ to $2y$ and the hash still works.",
      },
    ],
  },
  "fake-data-generator": {
    title: "Fake Data Generator – Test Data as JSON, CSV, TSV or SQL",
    intro:
      "This tool creates rows of made-up data for testing, such as names, emails, addresses, companies, dates, and IDs. You choose the fields and their order, the number of rows, and one of 13 locales. The output is JSON, CSV, TSV, or SQL INSERT statements.",
    steps: [
      "Start from a preset (Users, Products, Addresses, or Employees) or add fields from Available Fields.",
      "Drag the fields to change their order, and click × to remove one.",
      "Set Rows (1 to 1000), Format, and Locale. For SQL, also set the Table name.",
      "Click Generate, then Copy or Download the output.",
    ],
    faq: [
      {
        question: "Is the generated data real?",
        answer:
          "No. The values are random and come from the Faker library. A name or an email address can still match a real one by chance, so do not send messages to the generated addresses.",
      },
      {
        question: "Can I use the fake credit card numbers to pay?",
        answer:
          "No. They only have the right format and are not linked to an account. To test payments, use the test card numbers from your payment provider.",
      },
      {
        question: "How do I generate test data for a SQL database?",
        answer:
          "Choose SQL as the format and enter the table name. You get one INSERT statement per row, with column names made from the field names, such as full_name. The table itself is not created, so it must already exist.",
      },
      {
        question: "Can I add the same field twice?",
        answer:
          "You can add it to the list, but the output has only one column for it, because the column name comes from the field name.",
      },
    ],
  },
  "hash-generator": {
    title: "Hash Generator – MD5, SHA-256, SHA-3, BLAKE3 and HMAC",
    intro:
      "This tool calculates hashes for text, files, and web addresses. It supports 26 algorithms, including MD5, SHA-1, SHA-256, SHA-512, SHA-3, BLAKE3, CRC32, and xxHash, and can show several at once. It can also compute HMACs and SRI values, and check a download against a hash or a SHA256SUMS file.",
    steps: [
      "Choose Text, Files, or URL and add your input. Text can also be read as hex or Base64 bytes.",
      "Select the algorithms and the Output format: hex, uppercase hex, Base64, or Base64URL.",
      "Turn on HMAC and enter a secret if you need a keyed hash.",
      "To check a file, paste the expected hash or the contents of a SHA256SUMS file under Verify.",
      "Copy a result, or click SRI next to SHA-256, SHA-384, or SHA-512 for an integrity value.",
    ],
    faq: [
      {
        question: "How do I verify a file's SHA-256 checksum?",
        answer:
          "Choose Files, drop the file, and paste the checksum from the download page under Verify. A badge shows whether it matches. A match means the file is the same as the one the checksum was made from.",
      },
      {
        question: "Can a hash be decrypted?",
        answer:
          "No. A hash is one-way and does not contain the original data. Websites that claim to decrypt MD5 look the hash up in a list of known inputs.",
      },
      {
        question: "Is MD5 still safe to use?",
        answer:
          "Only for finding accidental changes. MD5 and SHA-1 are broken, because two different files with the same hash can be made on purpose. Use SHA-256 or BLAKE3 for security, and bcrypt or Argon2 for passwords.",
      },
      {
        question: "Are my files uploaded?",
        answer:
          "No. Text and files are hashed in your browser. In URL mode your browser downloads the address directly from its server, so that site sees a normal request, and it must allow cross-origin requests for this to work.",
      },
    ],
  },
  "id-generator": {
    title: "UUID Generator – v4, v7, ULID, Nano ID, CUID2 and KSUID",
    intro:
      "This tool creates unique IDs, one or up to 1,000 at a time. It supports UUID v1, v3, v4, v5, v6, and v7, as well as ULID, Nano ID, CUID2, and KSUID. It can also convert UUIDs between v1 and v6.",
    steps: [
      "Choose an ID Type.",
      "Set Count to the number of IDs you need, from 1 to 1000.",
      "For UUID v3 and v5, choose a Namespace and enter a Name. For the conversions, paste the UUIDs, one per line.",
      "Click Generate or Convert, then Copy the list.",
    ],
    faq: [
      {
        question: "What is the difference between UUID v4 and v7?",
        answer:
          "UUID v4 is fully random. UUID v7 starts with a timestamp in milliseconds and fills the rest with random bits, so new IDs sort after older ones. That makes v7 a better database key, but it reveals when the ID was created.",
      },
      {
        question: "Can two UUIDs be the same?",
        answer:
          "In theory yes, in practice no. A v4 UUID has 122 random bits. You would need to create about 2.7 quintillion (2.7 × 10^18) of them to reach a 50% chance of one duplicate.",
      },
      {
        question: "What is the difference between ULID and UUID?",
        answer:
          "Both are 128 bits long. A ULID is written as 26 characters without dashes and sorts by creation time. A UUID is written as 36 characters, and only some versions, such as v6 and v7, sort by time.",
      },
      {
        question: "Why does UUID v5 always give the same result?",
        answer:
          "Versions 3 and 5 are made by hashing the namespace and the name, so the same input always gives the same UUID. Use v4 or v7 if you need a new ID each time.",
      },
    ],
  },
  "license-generator": {
    title: "Open Source License Generator – MIT, Apache, GPL, BSD",
    intro:
      "This tool creates a LICENSE file for your project. Choose a license such as MIT, Apache 2.0, GPL 3.0, BSD, ISC, or MPL 2.0, and enter the year and copyright holder. For the main licenses it also lists the permissions, conditions, and limitations. More licenses from the SPDX list are available, along with a few joke licenses.",
    steps: [
      "Choose a License from the list.",
      "Read the short summary if the license has one.",
      "Enter the Year and Copyright holder. GPL, AGPL, and LGPL 3.0 also ask for a project name and description.",
      "Check the LICENSE Preview, then click Download LICENSE or Copy.",
      "Put the file in the top folder of your repository.",
    ],
    faq: [
      {
        question: "Which open source license should I choose?",
        answer:
          "MIT is short and lets people do almost anything if they keep the notice. Apache 2.0 is similar and adds a patent grant. GPL 3.0 requires people who distribute modified versions to share the source under the same license. This is general information, not legal advice.",
      },
      {
        question: "What is the difference between MIT and Apache 2.0?",
        answer:
          "Both allow commercial and closed-source use. Apache 2.0 also gives users an express patent license and asks people to mark the files they changed. MIT is much shorter and does not mention patents.",
      },
      {
        question: "What happens if my GitHub repository has no license?",
        answer:
          "Normal copyright applies, so others have no general permission to use, change, or share your code. On GitHub they can still view and fork a public repository, because the terms of service allow that.",
      },
      {
        question: "Where do I put the LICENSE file?",
        answer:
          "Put it in the root folder of the repository and name it LICENSE, LICENSE.txt, or LICENSE.md. GitHub detects common licenses and shows them on the repository page.",
      },
    ],
  },
  "password-generator": {
    title: "Random Password Generator – Passphrases, Hex and Base64",
    intro:
      "This tool creates random passwords, passphrases, codes that follow a pattern, and Hex or Base64 secrets. You can choose the character types, set minimums, exclude characters, and create up to 1,000 at once. It uses the browser's secure random generator and shows an entropy estimate for your settings.",
    steps: [
      "Choose a Format: Characters, Passphrase, Pattern, Hex, Base64, or Base64url. You can also start from a preset.",
      "Set the length, number of words, or number of bytes, and the Count.",
      "For Characters, choose the character types, minimums, and any characters to exclude.",
      "Check the strength and entropy, then click Generate.",
      "Copy one password, use Copy All, or save the list as TXT or CSV.",
    ],
    faq: [
      {
        question: "How long should a password be?",
        answer:
          "For a random password, 16 characters with letters, digits, and symbols is strong, at around 100 bits of entropy. Use a different one for each account and keep them in a password manager.",
      },
      {
        question: "Is a passphrase safer than a password?",
        answer:
          "It depends on the length. Each word from the 7,776-word EFF list adds about 12.9 bits, so five random words give about 65 bits and seven give about 90. Passphrases are easier to remember and type, but the words must be picked at random.",
      },
      {
        question: "How do I generate a 256-bit key?",
        answer:
          "Choose Hex with length 64 (the Hex 64 preset), or Base64 with 32 bytes. Both give 256 random bits.",
      },
      {
        question: "Are the passwords stored or sent anywhere?",
        answer:
          "No. They are created in your browser and are gone when you close the page. Only your settings, such as length and format, are saved in the browser for your next visit.",
      },
    ],
  },
  "key-generator": {
    title: "RSA Key Generator – Public and Private Key in PEM",
    intro:
      "This tool creates an RSA key pair with 1024, 2048, 3072, or 4096 bits. The public key is in SPKI format and the private key in PKCS#8 format, both as PEM text that OpenSSL and most programming languages can read. The keys are made in your browser with the Web Crypto API.",
    steps: [
      "Choose a Key Size. 2048 is a good default. Use 1024 only for tests.",
      "Enter a Passphrase if you want to encrypt the private key.",
      "Click Generate and wait. A 4096-bit key can take several seconds.",
      "Copy or download both keys, and keep the private key secret.",
    ],
    faq: [
      {
        question: "Is a 2048-bit RSA key enough?",
        answer:
          "Yes, 2048 bits is still accepted as secure for general use. 4096 bits gives a larger safety margin but is slower. Do not use 1024-bit keys except for tests.",
      },
      {
        question: "Can I open the passphrase-protected key with OpenSSL?",
        answer:
          "Yes. It is a standard encrypted PKCS#8 key (PBKDF2 with SHA-256, AES-256-CBC). To remove the passphrase, run openssl pkey -in rsa_private.pem -out plain.pem. Keys made here with a passphrase before 2027 used a different layout that OpenSSL cannot read, so generate new ones.",
      },
      {
        question: "Can I use these keys for SSH?",
        answer:
          "Not as they are. The downloaded rsa_public.pem is a PEM file, while SSH servers expect a line that starts with ssh-rsa. You can convert it with ssh-keygen -i -m PKCS8 -f rsa_public.pem, or create the pair with an SSH key generator.",
      },
      { question: "Is my private key sent to a server?", answer: privacyAnswer },
    ],
  },
  "totp-generator": {
    title: "TOTP Generator – 2FA Codes from a Secret Key",
    intro:
      "This tool creates the time-based one-time codes (TOTP) used for two-factor authentication. Enter a Base32 secret, or generate a new one, and it shows the current code with a countdown. It also checks codes and makes a QR code that you can scan with an authenticator app.",
    steps: [
      "Paste your Secret Key in Base32, or click Generate for a new one.",
      "Set Algorithm, Digits, and Period if your service does not use the usual SHA-1, 6 digits, and 30 seconds.",
      "Read the Current Code and click Copy Code.",
      "To add the secret to an app, enter the Issuer and Account and scan the QR code.",
      "To test a code from an app, type it under Verify Code and click Verify.",
    ],
    faq: [
      {
        question: "Why is my TOTP code invalid?",
        answer:
          "The most common reason is a wrong clock. TOTP uses the current time, so set your device to automatic time. Also check that the secret, algorithm, digits, and period match the service. This tool accepts codes from one period before or after the current one.",
      },
      {
        question: "How do I get a 2FA code without a phone?",
        answer:
          "You need the secret key that the service showed when you turned on 2FA, often under a link like \"can't scan the QR code\". Paste it here to see the current code. Without the secret, use the recovery codes from the service.",
      },
      {
        question: "Does it work with Google Authenticator and Authy?",
        answer:
          "Yes. They use the same standard, RFC 6238. For the best compatibility keep SHA-1, 6 digits, and 30 seconds, because some apps ignore other settings.",
      },
      {
        question: "Is it safe to enter my 2FA secret here?",
        answer:
          "The secret stays in your browser and is not uploaded or saved. Still, anyone who has it can create your codes, so use this tool mainly for testing and keep your real codes in an authenticator app.",
      },
    ],
  },
};
