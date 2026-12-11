import assert from "node:assert/strict";
import test from "node:test";
import { defaultFileName, describeKey, encodeOpenSshPrivateKey, fingerprints, generateKey, importKeyText, keyDetails, parseOpenSshPrivateKey, parsePublicKeyText, publicKeyLine, sshKeygenCommand } from "../src/lib/ssh-keys.ts";

// Throwaway keys created with ssh-keygen and openssl only for these tests.
// They are not used anywhere else.
const sshKeys = [
  ["id_ed25519", "Ed25519 256-bit", "id_ed25519", "SHA256:81ww+RQ6ND/EjMv2B5US80k+Q3DBezeWKg8ASkSj31U", "MD5:5f:dc:2c:83:60:3e:98:99:64:cc:e0:3a:63:55:a6:c9", "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW\nQyNTUxOQAAACAvql1xSIjW3aqEzPRqX13PfvVZ5oCjiR5yi6zB6KQU/QAAAJhEwaYXRMGm\nFwAAAAtzc2gtZWQyNTUxOQAAACAvql1xSIjW3aqEzPRqX13PfvVZ5oCjiR5yi6zB6KQU/Q\nAAAEASCE+Ued/clWQU+W1It2wcRdgU495Qt8nSPgBBRr4BZi+qXXFIiNbdqoTM9GpfXc9+\n9VnmgKOJHnKLrMHopBT9AAAAE2ZpeHR1cmVAZXhhbXBsZS5jb20BAg==\n-----END OPENSSH PRIVATE KEY-----", "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIC+qXXFIiNbdqoTM9GpfXc9+9VnmgKOJHnKLrMHopBT9 fixture@example.com"],
  ["id_ecdsa384", "ECDSA 384-bit (nistp384)", "id_ecdsa", "SHA256:YbxwMkrmkl+atWZLx50uO+8e6kLtr2rBCdMBjx2PJ40", "MD5:2c:92:7d:23:9c:e5:55:50:12:4b:03:1e:e9:c7:cb:09", "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAiAAAABNlY2RzYS\n1zaGEyLW5pc3RwMzg0AAAACG5pc3RwMzg0AAAAYQQxVEjPGNkDbNqz6dd5zOaFu9m1ylFr\nSS+Vp2hIbrhi/W6EQvjhAqXvJ6Bc8WOUXagCIW8ScDEeZ6L9/uGtEBwQ9Xt46hNwKP/efE\nugLEyTMX6bGUb2+6EoRw73vJGbPt0AAADg5vWRNeb1kTUAAAATZWNkc2Etc2hhMi1uaXN0\ncDM4NAAAAAhuaXN0cDM4NAAAAGEEMVRIzxjZA2zas+nXeczmhbvZtcpRa0kvladoSG64Yv\n1uhEL44QKl7yegXPFjlF2oAiFvEnAxHmei/f7hrRAcEPV7eOoTcCj/3nxLoCxMkzF+mxlG\n9vuhKEcO97yRmz7dAAAAMQDoABu4hC8hN9EF2D+J4qokI8eAUkniUhen3jYRyLfsPjT1JT\n0VUPuo9jiyHSUmv00AAAAWZml4dHVyZTM4NEBleGFtcGxlLmNvbQE=\n-----END OPENSSH PRIVATE KEY-----", "ecdsa-sha2-nistp384 AAAAE2VjZHNhLXNoYTItbmlzdHAzODQAAAAIbmlzdHAzODQAAABhBDFUSM8Y2QNs2rPp13nM5oW72bXKUWtJL5WnaEhuuGL9boRC+OECpe8noFzxY5RdqAIhbxJwMR5nov3+4a0QHBD1e3jqE3Ao/958S6AsTJMxfpsZRvb7oShHDve8kZs+3Q== fixture384@example.com"],
  ["id_ecdsa521", "ECDSA 521-bit (nistp521)", "id_ecdsa", "SHA256:el060p76ZYu/M9fEUXBnjL1gWykSkZ8Lt9YF/aifU0A", "MD5:69:35:fc:e9:c3:ff:43:41:fe:0a:4c:7b:20:c4:06:77", "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAArAAAABNlY2RzYS\n1zaGEyLW5pc3RwNTIxAAAACG5pc3RwNTIxAAAAhQQBBFxem5cSbZT2YX1G4zpBocKK02TB\nl4fWuaBYwxsdRuIqlwrsJpEpUp/jzv0KOmgPQEQyhbYioSZk/HoxRXcw3/oAbvqUqzHP6H\nsm9PesIwtY6FlevA+UsNABzdcADBGhnEFLId8aUVmDBBmhOHULAXHiwOHrCd/aKAFBgmwF\nY3j+Cv4AAAEYPVkjJj1ZIyYAAAATZWNkc2Etc2hhMi1uaXN0cDUyMQAAAAhuaXN0cDUyMQ\nAAAIUEAQRcXpuXEm2U9mF9RuM6QaHCitNkwZeH1rmgWMMbHUbiKpcK7CaRKVKf4879Cjpo\nD0BEMoW2IqEmZPx6MUV3MN/6AG76lKsxz+h7JvT3rCMLWOhZXrwPlLDQAc3XAAwRoZxBSy\nHfGlFZgwQZoTh1CwFx4sDh6wnf2igBQYJsBWN4/gr+AAAAQgE3pHODMzFcMR2IQqiGINFm\nnuQhWEc1mFxCzBDKdUK4I7fed0E5GA+jbQnb3gnf0Sd63nGEq+zktpowy1dsOVV5LgAAAB\nZmaXh0dXJlNTIxQGV4YW1wbGUuY29tAQIDBA==\n-----END OPENSSH PRIVATE KEY-----", "ecdsa-sha2-nistp521 AAAAE2VjZHNhLXNoYTItbmlzdHA1MjEAAAAIbmlzdHA1MjEAAACFBAEEXF6blxJtlPZhfUbjOkGhworTZMGXh9a5oFjDGx1G4iqXCuwmkSlSn+PO/Qo6aA9ARDKFtiKhJmT8ejFFdzDf+gBu+pSrMc/oeyb096wjC1joWV68D5Sw0AHN1wAMEaGcQUsh3xpRWYMEGaE4dQsBceLA4esJ39ooAUGCbAVjeP4K/g== fixture521@example.com"],
  ["id_rsa", "RSA 3072-bit", "id_rsa", "SHA256:j5AWtIypY3pvjOvq7s0WvdT8I+rGXm1aIVdmtWTYoko", "MD5:e0:02:74:d9:69:ec:2e:24:e5:b6:bb:a4:47:6f:96:0b", "-----BEGIN OPENSSH PRIVATE KEY-----\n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\n-----END OPENSSH PRIVATE KEY-----", "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQDfbkoidlfW1iMXO+9inWfZjlYc04xNg1bVVlrUn4gpAmLh0eAxUC7IEK1TEyaTP3b+QaEa4vUrIqk1e0bsCOPbgiOIZFVvIlh9TizM9oFHYOx3vSLD2YHPezBeOf5fkPjlVr5LOCJnmTub64OIn4tEmc7Ltk54KUEbxooi+Q1nbSW32/++829muIBD6LMPYMcjLum7RVvid7cYgWgUnkZG62uS8TMoXIlkfKEJnW0Knny0pJrvow/PAe4qwCxvnjUHu3xf8D5MM0oa9yCOsMClhuWfPgM8WlPlPavloz86u8BZtcn6Zn70z5pjKnqoPL1iBGdUzmpf0Abkvnnl17vr1DJwM+vTD6K5Yu99d4Wr+QYruBb+RpxTFW75bccDGzVqiHxWqE5s4e1J7/KZRrKqBkPgNXUKg43Is03CgssNFOSs2Tj8qyUG5FRd6g65D4b2e38imyqQwdUVFS7ZYvS0yvjKd7ReVz5IHPzp2CtiINSOJaOoUVQLsDxSB7RaSCs= fixture@example.com"],
];

test("OpenSSH private keys from ssh-keygen expose the same public key and fingerprints", async () => {
  for (const [name, label, file, sha256, md5, privateKey, publicKey] of sshKeys) {
    const [key] = await importKeyText(privateKey);
    const details = keyDetails(key);
    assert.equal(details.publicKey, publicKey, name);
    assert.equal(details.sha256, sha256, name);
    assert.equal(details.md5, md5, name);
    assert.equal(details.label, label, name);
    assert.equal(defaultFileName(key), file, name);
  }
});

test("OpenSSH private keys round-trip through the encoder", async () => {
  for (const [name, , , , , privateKey] of sshKeys) {
    const original = parseOpenSshPrivateKey(privateKey);
    const encoded = encodeOpenSshPrivateKey(original);
    assert.match(encoded, /^-----BEGIN OPENSSH PRIVATE KEY-----\n[\s\S]+\n-----END OPENSSH PRIVATE KEY-----\n$/);
    assert.ok(encoded.split("\n").every((line) => line.length <= 70), name);
    const copy = parseOpenSshPrivateKey(encoded);
    assert.equal(publicKeyLine(copy, copy.comment), publicKeyLine(original, original.comment), name);
    assert.equal(copy.comment, original.comment, name);
    assert.deepEqual(Buffer.from(copy.blob), Buffer.from(original.blob), name);
  }
});

test("public key text parses options, comments, and several lines", () => {
  const ed25519Line = sshKeys[0][6];
  const rsaLine = sshKeys[3][6];
  const keys = parsePublicKeyText(`# a comment
restrict,command="echo hi" ${ed25519Line.replace(" fixture@example.com", "")}
not a key
${rsaLine}`);
  assert.equal(keys.length, 2);
  assert.equal(keys[0].comment, "");
  assert.equal(keys[1].comment, "fixture@example.com");
  assert.equal(publicKeyLine(keys[1].key, keys[1].comment), rsaLine);
});

test("unknown public key types still get fingerprints", () => {
  const [{ key, comment }] = parsePublicKeyText("ssh-dss AAAAB3NzaC1kc3MAAACBAK4c9RjFCwLN9T+UsaIlLaDLgxL0CSyy+sog2WqfmulhUcMuVuDXIbrmvMIX7N9KLRQrFC/aeOWGwxvJOA7o32D2qicVQgQjt2PmZNFYGQ45ib++LrjBiptwQwywlc/fZv+eNgYtz0jXLkXuFrt2EAWyhQm5SpXnEeTJSeN8LfoRAAAAFQCUVfVPjXt5FkhOViDRG8d/DXjlLQAAAIBLbJUkEUoyvHGd+gBMqMUfaH5/Og7yjCQPgIvYfoVlHQKN/HZ+PBuw2xOVN3wfu9fQ+zU60mcRSr1KnZate1RsGCPvv4qn34ukQZ4jRtart0CawtDw/kKRU4hOrx32Bc4KF4mJcmAm0JxhZtOGnlGEhC9XZYlZd457wh5Ogm3jPwAAAIAXEwHtO1xrYLVisG/5PH9iQQTcYfpMkl8My37JUMtWVNJb9p11XvHpVDrNNlD1agQ/ja8FvbG8SKKfpQ8qrAETfcRcZ9TMld8Sp+Y5GNcYBhaGrjwg0vsRMs2cXJxKJ2nvzo/evuiAdEDgZrc1fuhxkEwZe3SDtdXyJ/sIx9L+Pg== dsa@example.com");
  assert.equal(key.type, "ssh-dss");
  assert.equal(comment, "dsa@example.com");
  assert.equal(fingerprints(key.blob).sha256, "SHA256:aH8vNFNWpOCSQhetmtBYDWa4Xsc1tN71LC+FSPagg7s");
});

test("passphrase-protected keys are rejected with guidance", async () => {
  const locked = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAACmFlczI1Ni1jdHIAAAAGYmNyeXB0AAAAGAAAABB+CSxZ8F\n3p3QlB7+udZL/EAAAAGAAAAAEAAAAzAAAAC3NzaC1lZDI1NTE5AAAAIP63rzF6klpKMXul\nkVuCIOjyrd4lODAT5V5IVSISQJoXAAAAoOUbXcT4tjCH6rL5sILPMnrFjTDzpeUl+z3J5R\n0+VW278UfcgTdpkkrV/YpnGqG7QG7sHYyzWr1i93vrKw/cTeUGZDE1lbyc8Ml6fKEAqJkQ\n273rAe1KcPDWvvvYHRPZfs3RBHpGGotnpIQatkOvOjo/gjkChIhMGe/Khjo04maXQsoIPX\nncd58leZg4QixTR/djPPb6Y9bUQfPdpxBDILg=\n-----END OPENSSH PRIVATE KEY-----";
  await assert.rejects(importKeyText(locked), /passphrase/);
  await assert.rejects(importKeyText("-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----"), /passphrase/);
  await assert.rejects(importKeyText("hello"), /No key was found/);
});

test("PEM keys from openssl convert to OpenSSH public keys", async () => {
  for (const [label, pem, expected] of [
  ["RSA PKCS#1 private", "-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA4g+ndYqilx4MYUqz+jS/zHfp+8H0zXktxdRU+6vhUpmwISkj\niPHsAWanRxHfrlzkyVhPqU421lmBFCVqHmUGGPg6GjsgIV9ZqbBeIkjHPPRS8X3A\nXBicu+9+BE54738CXjDWDHB9KufbMhN8HjJzO5Fsjmfi6x69QaV7SVce3hE+i36B\nkwQsWsUVXXgJ+Lf/5A8NJRmCH6uGavTcbAKHBqs7BXvBVwYBpDWO5cDqZSDrNhMJ\nG8PnxRm+LIn+fo/VYHehPQNFP0RnqudH5ZSyJX9RYunZ4UqzS2aCM5lbH3PANedM\nJ8pkvIa5QIowd3HSo7AJNb32qnqmHyr1gq6xOwIDAQABAoIBAHD7duv5soJJi9Fy\nZxo1k+iKxCBGE2ZAWr6lfSXdhTtlwZAJQg/XLWeT2SXdiohYOCZjY0kQZLrjt+4M\nNwni3tXK9isXAtt7DtKO6bVD34QY7n1wppvA11DchQR8/ddhCJtv2AMWk5BGmhhg\ngaeL+mi6qWFRDaoKTneJT+FbT/uW/QG5j6Hbpl4Pi0HYBteJXv4tke/m58shSANW\nT+Q8MRirJPKm4DZ6imBS9VJQiK0Sxp7+R1ZlBewc3xixfwb+R9dIzC0POekw4X/Y\nln+1D9erCWo3T0JFr4+tD0o4RiUX4wK+qOQejlQdi0idwpWhNrQGim5phpHhrTVJ\ncuKinsECgYEA/OTFoIfKKClxfxdpU2PDxPIVQC3shBarBy1pQ6ZGmb7P5VxjKWc6\n70tOaY1jkzUgnLkndv5+7yaJbeDL3c90VItqJhOq8CfJl93dC2AEzK20Fy34YckL\nEPEtVfMDaZt6DShyZAbrPHlSOWyy/kTSl74MOWhZ69YaHy4i5nW/osECgYEA5NaB\nyITNRkXf7nCUoVWWHvXtF2UU5hpoLuPVfBud0XEzNrI86QmjSnEXBxqhHlrK6nfV\nPBjZyK48YQZgoGGYtl6RtS/ANBsqnfZUaqfWY82ohmF4t2jDPJDDru3PFdARqV8s\nLy/O1qVBGFubbX4YmAf78i8cb1ApFupKCKoXnvsCgYBvAIN2SOQE6Nv2avJCNgIS\nCigluYKdH84GInqXxP4sMcLS69Bitfr6WdWbIwJX9PPRlrup0V8p3YJpBki1nX90\nNJVtDSj0rKIh1LJXcdfpdz0bB4SEd1gyIYpCtZ4D1silyeEb4qWSL7ZVmk6eqNq+\n3B5FfHYrvBhPI1MSURDCgQKBgQCxyCDOCrZ7qN9/HAGskZRuezr2GPayicN04lZB\n9CaYx6w1CyYdGfq9Y7yzLTINJhZNMEn+RYQ0z4BjFJRPJWOCE1h5/h4BnTVvwSb2\nMWxy3xzVQbaKLx621/Te2ywuUxbVkfX+ttKnmX1IEitfVj5/JnzLO2SI6irx/ZUE\nxDhTrwKBgQDvhfvrvaIVzxxj6IBajYcL2DxJg56wnNdzTEDZ5igEeQiF0EwYnrko\njZ6l9r2dioBoRs0lEosIeJFFktbLd0+M5InoWVF6QUUcy8hItQwezmMooGGWjcYq\ntWgFshpeTZ+YTrWqioA3q7S0GJQNzHA2XJ+Cjts30mWqOi/n3V3uqg==\n-----END RSA PRIVATE KEY-----", "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQDiD6d1iqKXHgxhSrP6NL/Md+n7wfTNeS3F1FT7q+FSmbAhKSOI8ewBZqdHEd+uXOTJWE+pTjbWWYEUJWoeZQYY+DoaOyAhX1mpsF4iSMc89FLxfcBcGJy7734ETnjvfwJeMNYMcH0q59syE3weMnM7kWyOZ+LrHr1BpXtJVx7eET6LfoGTBCxaxRVdeAn4t//kDw0lGYIfq4Zq9NxsAocGqzsFe8FXBgGkNY7lwOplIOs2Ewkbw+fFGb4sif5+j9Vgd6E9A0U/RGeq50fllLIlf1Fi6dnhSrNLZoIzmVsfc8A150wnymS8hrlAijB3cdKjsAk1vfaqeqYfKvWCrrE7"],
  ["RSA PKCS#8 private", "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDiD6d1iqKXHgxh\nSrP6NL/Md+n7wfTNeS3F1FT7q+FSmbAhKSOI8ewBZqdHEd+uXOTJWE+pTjbWWYEU\nJWoeZQYY+DoaOyAhX1mpsF4iSMc89FLxfcBcGJy7734ETnjvfwJeMNYMcH0q59sy\nE3weMnM7kWyOZ+LrHr1BpXtJVx7eET6LfoGTBCxaxRVdeAn4t//kDw0lGYIfq4Zq\n9NxsAocGqzsFe8FXBgGkNY7lwOplIOs2Ewkbw+fFGb4sif5+j9Vgd6E9A0U/RGeq\n50fllLIlf1Fi6dnhSrNLZoIzmVsfc8A150wnymS8hrlAijB3cdKjsAk1vfaqeqYf\nKvWCrrE7AgMBAAECggEAcPt26/mygkmL0XJnGjWT6IrEIEYTZkBavqV9Jd2FO2XB\nkAlCD9ctZ5PZJd2KiFg4JmNjSRBkuuO37gw3CeLe1cr2KxcC23sO0o7ptUPfhBju\nfXCmm8DXUNyFBHz912EIm2/YAxaTkEaaGGCBp4v6aLqpYVENqgpOd4lP4VtP+5b9\nAbmPodumXg+LQdgG14le/i2R7+bnyyFIA1ZP5DwxGKsk8qbgNnqKYFL1UlCIrRLG\nnv5HVmUF7BzfGLF/Bv5H10jMLQ856TDhf9iWf7UP16sJajdPQkWvj60PSjhGJRfj\nAr6o5B6OVB2LSJ3ClaE2tAaKbmmGkeGtNUly4qKewQKBgQD85MWgh8ooKXF/F2lT\nY8PE8hVALeyEFqsHLWlDpkaZvs/lXGMpZzrvS05pjWOTNSCcuSd2/n7vJolt4Mvd\nz3RUi2omE6rwJ8mX3d0LYATMrbQXLfhhyQsQ8S1V8wNpm3oNKHJkBus8eVI5bLL+\nRNKXvgw5aFnr1hofLiLmdb+iwQKBgQDk1oHIhM1GRd/ucJShVZYe9e0XZRTmGmgu\n49V8G53RcTM2sjzpCaNKcRcHGqEeWsrqd9U8GNnIrjxhBmCgYZi2XpG1L8A0Gyqd\n9lRqp9ZjzaiGYXi3aMM8kMOu7c8V0BGpXywvL87WpUEYW5ttfhiYB/vyLxxvUCkW\n6koIqhee+wKBgG8Ag3ZI5ATo2/Zq8kI2AhIKKCW5gp0fzgYiepfE/iwxwtLr0GK1\n+vpZ1ZsjAlf089GWu6nRXyndgmkGSLWdf3Q0lW0NKPSsoiHUsldx1+l3PRsHhIR3\nWDIhikK1ngPWyKXJ4RvipZIvtlWaTp6o2r7cHkV8diu8GE8jUxJREMKBAoGBALHI\nIM4Ktnuo338cAayRlG57OvYY9rKJw3TiVkH0JpjHrDULJh0Z+r1jvLMtMg0mFk0w\nSf5FhDTPgGMUlE8lY4ITWHn+HgGdNW/BJvYxbHLfHNVBtoovHrbX9N7bLC5TFtWR\n9f620qeZfUgSK19WPn8mfMs7ZIjqKvH9lQTEOFOvAoGBAO+F++u9ohXPHGPogFqN\nhwvYPEmDnrCc13NMQNnmKAR5CIXQTBieuSiNnqX2vZ2KgGhGzSUSiwh4kUWS1st3\nT4zkiehZUXpBRRzLyEi1DB7OYyigYZaNxiq1aAWyGl5Nn5hOtaqKgDertLQYlA3M\ncDZcn4KO2zfSZao6L+fdXe6q\n-----END PRIVATE KEY-----", "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQDiD6d1iqKXHgxhSrP6NL/Md+n7wfTNeS3F1FT7q+FSmbAhKSOI8ewBZqdHEd+uXOTJWE+pTjbWWYEUJWoeZQYY+DoaOyAhX1mpsF4iSMc89FLxfcBcGJy7734ETnjvfwJeMNYMcH0q59syE3weMnM7kWyOZ+LrHr1BpXtJVx7eET6LfoGTBCxaxRVdeAn4t//kDw0lGYIfq4Zq9NxsAocGqzsFe8FXBgGkNY7lwOplIOs2Ewkbw+fFGb4sif5+j9Vgd6E9A0U/RGeq50fllLIlf1Fi6dnhSrNLZoIzmVsfc8A150wnymS8hrlAijB3cdKjsAk1vfaqeqYfKvWCrrE7"],
  ["RSA SPKI public", "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA4g+ndYqilx4MYUqz+jS/\nzHfp+8H0zXktxdRU+6vhUpmwISkjiPHsAWanRxHfrlzkyVhPqU421lmBFCVqHmUG\nGPg6GjsgIV9ZqbBeIkjHPPRS8X3AXBicu+9+BE54738CXjDWDHB9KufbMhN8HjJz\nO5Fsjmfi6x69QaV7SVce3hE+i36BkwQsWsUVXXgJ+Lf/5A8NJRmCH6uGavTcbAKH\nBqs7BXvBVwYBpDWO5cDqZSDrNhMJG8PnxRm+LIn+fo/VYHehPQNFP0RnqudH5ZSy\nJX9RYunZ4UqzS2aCM5lbH3PANedMJ8pkvIa5QIowd3HSo7AJNb32qnqmHyr1gq6x\nOwIDAQAB\n-----END PUBLIC KEY-----", "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQDiD6d1iqKXHgxhSrP6NL/Md+n7wfTNeS3F1FT7q+FSmbAhKSOI8ewBZqdHEd+uXOTJWE+pTjbWWYEUJWoeZQYY+DoaOyAhX1mpsF4iSMc89FLxfcBcGJy7734ETnjvfwJeMNYMcH0q59syE3weMnM7kWyOZ+LrHr1BpXtJVx7eET6LfoGTBCxaxRVdeAn4t//kDw0lGYIfq4Zq9NxsAocGqzsFe8FXBgGkNY7lwOplIOs2Ewkbw+fFGb4sif5+j9Vgd6E9A0U/RGeq50fllLIlf1Fi6dnhSrNLZoIzmVsfc8A150wnymS8hrlAijB3cdKjsAk1vfaqeqYfKvWCrrE7"],
  ["EC SEC1 private", "-----BEGIN EC PRIVATE KEY-----\nMHcCAQEEIKPVb/JaKYjv/wWOhG2Z1ymvt+mMWYSMGTXQ3zvyAVdmoAoGCCqGSM49\nAwEHoUQDQgAEGWqelqdB1eoTt9QB92YJV/CECf3ZlYjfQ+ABkARHYyUAvPurJAer\nPJY6nuqCWki3a0lcTuZbfZVYXsY82Qy1IQ==\n-----END EC PRIVATE KEY-----", "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBBlqnpanQdXqE7fUAfdmCVfwhAn92ZWI30PgAZAER2MlALz7qyQHqzyWOp7qglpIt2tJXE7mW32VWF7GPNkMtSE="],
  ["EC PKCS#8 private", "-----BEGIN PRIVATE KEY-----\nMIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgo9Vv8lopiO//BY6E\nbZnXKa+36YxZhIwZNdDfO/IBV2ahRANCAAQZap6Wp0HV6hO31AH3ZglX8IQJ/dmV\niN9D4AGQBEdjJQC8+6skB6s8ljqe6oJaSLdrSVxO5lt9lVhexjzZDLUh\n-----END PRIVATE KEY-----", "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBBlqnpanQdXqE7fUAfdmCVfwhAn92ZWI30PgAZAER2MlALz7qyQHqzyWOp7qglpIt2tJXE7mW32VWF7GPNkMtSE="],
  ["EC SPKI public", "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEGWqelqdB1eoTt9QB92YJV/CECf3Z\nlYjfQ+ABkARHYyUAvPurJAerPJY6nuqCWki3a0lcTuZbfZVYXsY82Qy1IQ==\n-----END PUBLIC KEY-----", "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBBlqnpanQdXqE7fUAfdmCVfwhAn92ZWI30PgAZAER2MlALz7qyQHqzyWOp7qglpIt2tJXE7mW32VWF7GPNkMtSE="],
  ["Ed25519 PKCS#8 private", "-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIGapCZadBVQiX9xLajFm6eHJQn4Ks79rJz0LEnBYna/h\n-----END PRIVATE KEY-----", "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPzJzcy/Cbi11gQCOTbyRJP50Oz9CAwPftB/H616ejod"],
  ["Ed25519 SPKI public", "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA/MnNzL8JuLXWBAI5NvJEk/nQ7P0IDA9+0H8frXp6Oh0=\n-----END PUBLIC KEY-----", "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPzJzcy/Cbi11gQCOTbyRJP50Oz9CAwPftB/H616ejod"],
  ]) {
    const [key] = await importKeyText(pem);
    assert.equal(publicKeyLine(key), expected, label);
  }
});

test("generated keys are consistent for every algorithm", async () => {
  const sizes = { ed25519: { bits: 256 }, ecdsa256: { bits: 256, point: 65 }, ecdsa384: { bits: 384, point: 97 }, ecdsa521: { bits: 521, point: 133 }, rsa3072: { bits: 3072 }, rsa4096: { bits: 4096 } };
  for (const algorithm of Object.keys(sizes)) {
    const key = await generateKey(algorithm, "me@example.com");
    const copy = parseOpenSshPrivateKey(encodeOpenSshPrivateKey(key));
    assert.equal(publicKeyLine(copy, copy.comment), publicKeyLine(key, key.comment), algorithm);
    assert.equal(copy.comment, "me@example.com", algorithm);
    assert.equal(describeKey(key), { ed25519: "Ed25519 256-bit", ecdsa256: "ECDSA 256-bit (nistp256)", ecdsa384: "ECDSA 384-bit (nistp384)", ecdsa521: "ECDSA 521-bit (nistp521)", rsa3072: "RSA 3072-bit", rsa4096: "RSA 4096-bit" }[algorithm], algorithm);
    assert.equal(keyDetails(copy).bits, sizes[algorithm].bits, algorithm);
    if (copy.curve) assert.equal(copy.point.length, sizes[algorithm].point, algorithm);
    if (copy.type === "ssh-ed25519") { assert.equal(copy.ed25519.length, 32, algorithm); assert.equal(copy.seed.length, 32, algorithm); }
  }
});

test("ssh-keygen command helper matches the algorithm", () => {
  assert.equal(sshKeygenCommand("ed25519", "a@b"), 'ssh-keygen -t ed25519 -C "a@b"');
  assert.equal(sshKeygenCommand("rsa4096", ""), "ssh-keygen -t rsa -b 4096");
  assert.equal(sshKeygenCommand("ecdsa384", ""), "ssh-keygen -t ecdsa -b 384");
});

test("damaged PEM and OpenSSH input gives a clear error", async () => {
  for (const bad of [
    "-----BEGIN RSA PRIVATE KEY-----\nMAA=\n-----END RSA PRIVATE KEY-----",
    "-----BEGIN PUBLIC KEY-----\nMAMCAQA=\n-----END PUBLIC KEY-----",
    "-----BEGIN EC PRIVATE KEY-----\nMIIBAAAA\n-----END EC PRIVATE KEY-----",
    "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----",
  ]) {
    await assert.rejects(importKeyText(bad), (error) => error instanceof Error && !(error instanceof TypeError));
  }
});
