// Generated from web-bot-auth 0.2.0, http-message-sig 0.3.0, jsonwebkey-thumbprint 0.1.0 and structured-headers 2.0.3. See LICENSES.txt.

// ../../../../tmp/shop-lib/node_modules/structured-headers/dist/util.js
var asciiRe = /^[\x20-\x7E]*$/;
var tokenRe = /^[a-zA-Z*][:/!#$%&'*+\-.^_`|~A-Za-z0-9]*$/;
var keyRe = /^[a-z*][*\-_.a-z0-9]*$/;
function isAscii(str) {
  return asciiRe.test(str);
}
function isValidTokenStr(str) {
  return tokenRe.test(str);
}
function isValidKeyStr(str) {
  return keyRe.test(str);
}
function isInnerList(input) {
  return Array.isArray(input[0]);
}
function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
function base64ToArrayBuffer(b64) {
  const binaryString = atob(b64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// ../../../../tmp/shop-lib/node_modules/structured-headers/dist/token.js
var Token = class {
  constructor(value) {
    if (!isValidTokenStr(value)) {
      throw new TypeError("Invalid character in Token string. Tokens must start with *, A-Z and the rest of the string may only contain a-z, A-Z, 0-9, :/!#$%&'*+-.^_`|~");
    }
    this.value = value;
  }
  toString() {
    return this.value;
  }
};

// ../../../../tmp/shop-lib/node_modules/structured-headers/dist/displaystring.js
var DisplayString = class {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
};

// ../../../../tmp/shop-lib/node_modules/structured-headers/dist/serializer.js
var SerializeError = class extends Error {
};
function serializeItem(input, params) {
  if (Array.isArray(input)) {
    return serializeBareItem(input[0]) + serializeParameters(input[1]);
  } else {
    return serializeBareItem(input) + (params ? serializeParameters(params) : "");
  }
}
function serializeInnerList(input) {
  return `(${input[0].map((value) => serializeItem(value)).join(" ")})${serializeParameters(input[1])}`;
}
function serializeBareItem(input) {
  if (typeof input === "number") {
    if (Number.isInteger(input)) {
      return serializeInteger(input);
    }
    return serializeDecimal(input);
  }
  if (typeof input === "string") {
    return serializeString(input);
  }
  if (input instanceof Token) {
    return serializeToken(input);
  }
  if (input instanceof ArrayBuffer) {
    return serializeByteSequence(input);
  }
  if (input instanceof DisplayString) {
    return serializeDisplayString(input);
  }
  if (input instanceof Date) {
    return serializeDate(input);
  }
  if (typeof input === "boolean") {
    return serializeBoolean(input);
  }
  throw new SerializeError(`Cannot serialize values of type ${typeof input}`);
}
function serializeInteger(input) {
  if (input < -999999999999999 || input > 999999999999999) {
    throw new SerializeError("Structured headers can only encode integers in the range range of -999,999,999,999,999 to 999,999,999,999,999 inclusive");
  }
  return input.toString();
}
function serializeDecimal(input) {
  const out = input.toFixed(3).replace(/0+$/, "");
  const signifantDigits = out.split(".")[0].replace("-", "").length;
  if (signifantDigits > 12) {
    throw new SerializeError("Fractional numbers are not allowed to have more than 12 significant digits before the decimal point");
  }
  return out;
}
function serializeString(input) {
  if (!isAscii(input)) {
    throw new SerializeError("Only ASCII strings may be serialized");
  }
  return `"${input.replace(/("|\\)/g, (v) => "\\" + v)}"`;
}
function serializeDisplayString(input) {
  let out = '%"';
  const textEncoder = new TextEncoder();
  for (const char of textEncoder.encode(input.toString())) {
    if (char === 37 || char === 34 || char <= 31 || char >= 127) {
      out += "%" + char.toString(16);
    } else {
      out += String.fromCharCode(char);
    }
  }
  return out + '"';
}
function serializeBoolean(input) {
  return input ? "?1" : "?0";
}
function serializeByteSequence(input) {
  return `:${arrayBufferToBase64(input)}:`;
}
function serializeToken(input) {
  return input.toString();
}
function serializeDate(input) {
  return "@" + Math.floor(input.getTime() / 1e3);
}
function serializeParameters(input) {
  return Array.from(input).map(([key, value]) => {
    let out = ";" + serializeKey(key);
    if (value !== true) {
      out += "=" + serializeBareItem(value);
    }
    return out;
  }).join("");
}
function serializeKey(input) {
  if (!isValidKeyStr(input)) {
    throw new SerializeError("Keys in dictionaries must only contain lowercase letter, numbers, _-*. and must start with a letter or *");
  }
  return input;
}

// ../../../../tmp/shop-lib/node_modules/structured-headers/dist/parser.js
function parseDictionary(input) {
  const parser = new Parser(input);
  return parser.parseDictionary();
}
function parseItem(input) {
  const parser = new Parser(input);
  return parser.parseItem();
}
var ParseError = class extends Error {
  constructor(position, message) {
    super(`Parse error: ${message} at offset ${position}`);
  }
};
var Parser = class {
  constructor(input) {
    this.input = input;
    this.pos = 0;
  }
  parseDictionary() {
    this.skipWS();
    const dictionary = /* @__PURE__ */ new Map();
    while (!this.eof()) {
      const thisKey = this.parseKey();
      let member;
      if (this.lookChar() === "=") {
        this.pos++;
        member = this.parseItemOrInnerList();
      } else {
        member = [true, this.parseParameters()];
      }
      dictionary.set(thisKey, member);
      this.skipOWS();
      if (this.eof()) {
        return dictionary;
      }
      this.expectChar(",");
      this.pos++;
      this.skipOWS();
      if (this.eof()) {
        throw new ParseError(this.pos, "Dictionary contained a trailing comma");
      }
    }
    return dictionary;
  }
  parseList() {
    this.skipWS();
    const members = [];
    while (!this.eof()) {
      members.push(this.parseItemOrInnerList());
      this.skipOWS();
      if (this.eof()) {
        return members;
      }
      this.expectChar(",");
      this.pos++;
      this.skipOWS();
      if (this.eof()) {
        throw new ParseError(this.pos, "A list may not end with a trailing comma");
      }
    }
    return members;
  }
  parseItem(standaloneItem = true) {
    if (standaloneItem)
      this.skipWS();
    const result = [
      this.parseBareItem(),
      this.parseParameters()
    ];
    if (standaloneItem)
      this.checkTrail();
    return result;
  }
  parseItemOrInnerList() {
    if (this.lookChar() === "(") {
      return this.parseInnerList();
    } else {
      return this.parseItem(false);
    }
  }
  parseInnerList() {
    this.expectChar("(");
    this.pos++;
    const innerList = [];
    while (!this.eof()) {
      this.skipWS();
      if (this.lookChar() === ")") {
        this.pos++;
        return [
          innerList,
          this.parseParameters()
        ];
      }
      innerList.push(this.parseItem(false));
      const nextChar = this.lookChar();
      if (nextChar !== " " && nextChar !== ")") {
        throw new ParseError(this.pos, "Expected a whitespace or ) after every item in an inner list");
      }
    }
    throw new ParseError(this.pos, "Could not find end of inner list");
  }
  parseBareItem() {
    const char = this.lookChar();
    if (char === void 0) {
      throw new ParseError(this.pos, "Unexpected end of string");
    }
    if (char.match(/^[-0-9]/)) {
      return this.parseIntegerOrDecimal();
    }
    if (char === '"') {
      return this.parseString();
    }
    if (char.match(/^[A-Za-z*]/)) {
      return this.parseToken();
    }
    if (char === ":") {
      return this.parseByteSequence();
    }
    if (char === "?") {
      return this.parseBoolean();
    }
    if (char === "@") {
      return this.parseDate();
    }
    if (char === "%") {
      return this.parseDisplayString();
    }
    throw new ParseError(this.pos, "Unexpected input");
  }
  parseParameters() {
    const parameters = /* @__PURE__ */ new Map();
    while (!this.eof()) {
      const char = this.lookChar();
      if (char !== ";") {
        break;
      }
      this.pos++;
      this.skipWS();
      const key = this.parseKey();
      let value = true;
      if (this.lookChar() === "=") {
        this.pos++;
        value = this.parseBareItem();
      }
      parameters.set(key, value);
    }
    return parameters;
  }
  parseIntegerOrDecimal() {
    let type = "integer";
    let sign = 1;
    let inputNumber = "";
    if (this.lookChar() === "-") {
      sign = -1;
      this.pos++;
    }
    if (!isDigit(this.lookChar())) {
      throw new ParseError(this.pos, "Expected a digit (0-9)");
    }
    while (!this.eof()) {
      const char = this.getChar();
      if (isDigit(char)) {
        inputNumber += char;
      } else if (type === "integer" && char === ".") {
        if (inputNumber.length > 12) {
          throw new ParseError(this.pos, "Exceeded maximum decimal length");
        }
        inputNumber += ".";
        type = "decimal";
      } else {
        this.pos--;
        break;
      }
      if (type === "integer" && inputNumber.length > 15) {
        throw new ParseError(this.pos, "Exceeded maximum integer length");
      }
      if (type === "decimal" && inputNumber.length > 16) {
        throw new ParseError(this.pos, "Exceeded maximum decimal length");
      }
    }
    if (type === "integer") {
      return parseInt(inputNumber, 10) * sign;
    } else {
      if (inputNumber.endsWith(".")) {
        throw new ParseError(this.pos, "Decimal cannot end on a period");
      }
      if (inputNumber.split(".")[1].length > 3) {
        throw new ParseError(this.pos, "Number of digits after the decimal point cannot exceed 3");
      }
      return parseFloat(inputNumber) * sign;
    }
  }
  parseString() {
    let outputString = "";
    this.expectChar('"');
    this.pos++;
    while (!this.eof()) {
      const char = this.getChar();
      if (char === "\\") {
        if (this.eof()) {
          throw new ParseError(this.pos, "Unexpected end of input");
        }
        const nextChar = this.getChar();
        if (nextChar !== "\\" && nextChar !== '"') {
          throw new ParseError(this.pos, "A backslash must be followed by another backslash or double quote");
        }
        outputString += nextChar;
      } else if (char === '"') {
        return outputString;
      } else if (!isAscii(char)) {
        throw new ParseError(this.pos, "Strings must be in the ASCII range");
      } else {
        outputString += char;
      }
    }
    throw new ParseError(this.pos, "Unexpected end of input");
  }
  parseDisplayString() {
    const chars = this.getChars(2);
    if (chars !== '%"') {
      throw new ParseError(this.pos, "Unexpected character. Display strings should start with %=");
    }
    const result = [];
    while (!this.eof()) {
      const char = this.getChar();
      if (char.charCodeAt(0) <= 31 || char.charCodeAt(0) >= 127 && char.charCodeAt(0) <= 255) {
        throw new ParseError(this.pos, "Invalid char found in DisplayString. Did you forget to escape?");
      }
      if (char === "%") {
        const hexChars = this.getChars(2);
        if (/^[0-9a-f]{2}$/.test(hexChars)) {
          result.push(parseInt(hexChars, 16));
        } else {
          throw new ParseError(this.pos, `Unexpected sequence after % in DispalyString: "${hexChars}". Note that hexidecimals must be lowercase`);
        }
        continue;
      }
      if (char === '"') {
        const textDecoder = new TextDecoder("utf-8", {
          fatal: true
        });
        try {
          return new DisplayString(textDecoder.decode(new Uint8Array(result)));
        } catch {
          throw new ParseError(this.pos, "Fatal error decoding UTF-8 sequence in Display String");
        }
      }
      result.push(char.charCodeAt(0));
    }
    throw new ParseError(this.pos, "Unexpected end of input");
  }
  parseToken() {
    let outputString = "";
    while (!this.eof()) {
      const char = this.lookChar();
      if (char === void 0 || !/^[:/!#$%&'*+\-.^_`|~A-Za-z0-9]$/.test(char)) {
        return new Token(outputString);
      }
      outputString += this.getChar();
    }
    return new Token(outputString);
  }
  parseByteSequence() {
    this.expectChar(":");
    this.pos++;
    const endPos = this.input.indexOf(":", this.pos);
    if (endPos === -1) {
      throw new ParseError(this.pos, 'Could not find a closing ":" character to mark end of Byte Sequence');
    }
    const b64Content = this.input.substring(this.pos, endPos);
    this.pos += b64Content.length + 1;
    if (!/^[A-Za-z0-9+/=]*$/.test(b64Content)) {
      throw new ParseError(this.pos, "ByteSequence does not contain a valid base64 string");
    }
    try {
      return base64ToArrayBuffer(b64Content);
    } catch {
      throw new ParseError(this.pos, "ByteSequence does not contain a valid base64 string");
    }
  }
  parseBoolean() {
    this.expectChar("?");
    this.pos++;
    const char = this.getChar();
    if (char === "1") {
      return true;
    }
    if (char === "0") {
      return false;
    }
    throw new ParseError(this.pos, 'Unexpected character. Expected a "1" or a "0"');
  }
  parseDate() {
    this.expectChar("@");
    this.pos++;
    let sign = 1;
    let inputNumber = "";
    if (this.lookChar() === "-") {
      sign = -1;
      this.pos++;
    }
    if (!isDigit(this.lookChar())) {
      throw new ParseError(this.pos, "Expected a digit (0-9)");
    }
    while (!this.eof()) {
      const char = this.getChar();
      if (isDigit(char)) {
        inputNumber += char;
      } else {
        throw new ParseError(this.pos, "Expected a digit (0-9), whitespace or EOL");
      }
    }
    if (inputNumber.length > 15) {
      throw new ParseError(this.pos, "Exceeded max length for a date value");
    }
    return new Date(parseInt(inputNumber, 10) * sign * 1e3);
  }
  parseKey() {
    if (!this.lookChar()?.match(/^[a-z*]/)) {
      throw new ParseError(this.pos, "A key must begin with an asterisk or letter (a-z)");
    }
    let outputString = "";
    while (!this.eof()) {
      const char = this.lookChar();
      if (char === void 0 || !/^[a-z0-9_\-.*]$/.test(char)) {
        return outputString;
      }
      outputString += this.getChar();
    }
    return outputString;
  }
  /**
   * Looks at the next character without advancing the cursor.
   *
   * Returns undefined if we were at the end of the string.
   */
  lookChar() {
    return this.input[this.pos];
  }
  /**
   * Checks if the next character is 'char', and fail otherwise.
   */
  expectChar(char) {
    if (this.lookChar() !== char) {
      throw new ParseError(this.pos, `Expected ${char}`);
    }
  }
  getChar() {
    return this.input[this.pos++];
  }
  getChars(count) {
    const result = this.input.substr(this.pos, count);
    this.pos += count;
    return result;
  }
  eof() {
    return this.pos >= this.input.length;
  }
  // Advances the pointer to skip all whitespace.
  skipOWS() {
    while (true) {
      const c = this.input.substr(this.pos, 1);
      if (c === " " || c === "	") {
        this.pos++;
      } else {
        break;
      }
    }
  }
  // Advances the pointer to skip all spaces
  skipWS() {
    while (this.lookChar() === " ") {
      this.pos++;
    }
  }
  // At the end of parsing, we need to make sure there are no bytes after the
  // header except whitespace.
  checkTrail() {
    this.skipWS();
    if (!this.eof()) {
      throw new ParseError(this.pos, "Unexpected characters at end of input");
    }
  }
};
var isDigitRegex = /^[0-9]$/;
function isDigit(char) {
  if (char === void 0)
    return false;
  return isDigitRegex.test(char);
}

// ../../../../tmp/shop-lib/node_modules/http-message-sig/dist/index.mjs
var SignatureErrorCode = Object.freeze({
  MissingField: "MissingField",
  MalformedField: "MalformedField",
  LabelRequired: "LabelRequired",
  LabelMismatch: "LabelMismatch",
  DuplicateLabel: "DuplicateLabel",
  InvalidComponent: "InvalidComponent",
  DuplicateComponent: "DuplicateComponent",
  UnsupportedFeature: "UnsupportedFeature",
  AlgorithmMismatch: "AlgorithmMismatch",
  PolicyViolation: "PolicyViolation",
  VerificationFailed: "VerificationFailed",
  ResolverFailed: "ResolverFailed"
});
var SignatureError = class extends Error {
  constructor(code, message, cause) {
    super(message);
    this.name = "SignatureError";
    this.code = code;
    this.cause = cause;
  }
};
function rsaHashName(algorithm) {
  if (!("hash" in algorithm)) return void 0;
  const hash = algorithm.hash;
  if (typeof hash !== "object" || hash === null || !("name" in hash)) return;
  return typeof hash.name === "string" ? hash.name : void 0;
}
function signatureAlgorithm(key) {
  if (key.algorithm.name === "Ed25519") return "ed25519";
  if (key.algorithm.name === "RSA-PSS" && rsaHashName(key.algorithm) === "SHA-512") return "rsa-pss-sha512";
  throw new SignatureError(SignatureErrorCode.UnsupportedFeature, `Unsupported WebCrypto algorithm ${key.algorithm.name}`);
}
function cryptoParameters(key) {
  return key.algorithm.name === "RSA-PSS" ? {
    name: "RSA-PSS",
    saltLength: 64
  } : { name: key.algorithm.name };
}
function createWebCryptoSigner(key) {
  if (key.type !== "private" || !key.usages.includes("sign")) throw new SignatureError(SignatureErrorCode.PolicyViolation, "Signing requires a private key with sign usage");
  const algorithm = signatureAlgorithm(key);
  return Object.freeze({
    algorithm,
    async sign(data) {
      return new Uint8Array(await crypto.subtle.sign(cryptoParameters(key), key, data));
    }
  });
}
function createWebCryptoVerifier(key) {
  if (key.type !== "public" || !key.usages.includes("verify")) throw new SignatureError(SignatureErrorCode.PolicyViolation, "Verification requires a public key with verify usage");
  const algorithm = signatureAlgorithm(key);
  return Object.freeze({
    algorithm,
    verify(data, signature) {
      return crypto.subtle.verify(cryptoParameters(key), key, signature, data);
    }
  });
}
var encoder = new TextEncoder();
var fieldNamePattern = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
var sfKeyPattern = /^[a-z*][a-z0-9_.*-]*$/;
var derivedComponents = /* @__PURE__ */ new Set([
  "@method",
  "@target-uri",
  "@authority",
  "@scheme",
  "@request-target",
  "@path",
  "@query",
  "@status"
]);
var unsupportedParameters = /* @__PURE__ */ new Set([
  "sf",
  "bs",
  "tr"
]);
function fail(code, message, cause) {
  throw new SignatureError(code, message, cause);
}
function cloneBareItem(value) {
  if (value instanceof ArrayBuffer) return value.slice(0);
  return value;
}
function validateParameterName(name) {
  if (!sfKeyPattern.test(name)) fail(SignatureErrorCode.MalformedField, `Invalid parameter name ${name}`);
}
function validateSerializableBareItem(value, location) {
  try {
    serializeItem(value);
  } catch (error) {
    fail(SignatureErrorCode.MalformedField, `Invalid ${location}`, error);
  }
}
function isRfc8941BareItem(value) {
  return !(value instanceof Date) && !(value instanceof DisplayString);
}
function validateBareItem(value, location) {
  if (!isRfc8941BareItem(value)) return fail(SignatureErrorCode.UnsupportedFeature, `${location} uses an RFC 9651-only value`);
  return cloneBareItem(value);
}
function copyParameters(input) {
  const output = {};
  for (const [name, value] of Object.entries(input)) {
    validateParameterName(name);
    if (value !== void 0) {
      validateSerializableBareItem(value, `parameter ${name}`);
      output[name] = cloneBareItem(value);
    }
  }
  validateKnownParameters(output);
  return Object.freeze(output);
}
function validateKnownParameters(parameters) {
  for (const name of ["created", "expires"]) {
    const value = parameters[name];
    if (value !== void 0 && (!Number.isInteger(value) || typeof value !== "number")) fail(SignatureErrorCode.MalformedField, `${name} must be an integer`);
  }
  for (const name of [
    "nonce",
    "alg",
    "keyid",
    "tag"
  ]) {
    const value = parameters[name];
    if (value !== void 0 && typeof value !== "string") fail(SignatureErrorCode.MalformedField, `${name} must be a string`);
  }
}
function parametersFromMap(parameters) {
  const output = {};
  for (const [name, value] of parameters) output[name] = validateBareItem(value, `Parameter ${name}`);
  validateKnownParameters(output);
  return Object.freeze(output);
}
function component(name, parameters = {}) {
  const normalizedName = normalizeComponentName(name);
  const copied = copyComponentParameters(parameters);
  validateComponent({
    name: normalizedName,
    parameters: copied
  });
  return Object.freeze({
    name: normalizedName,
    parameters: copied
  });
}
function copyComponentParameters(parameters) {
  const output = {};
  for (const [name, value] of Object.entries(parameters)) {
    validateParameterName(name);
    if (value !== void 0) {
      validateSerializableBareItem(value, `component parameter ${name}`);
      output[name] = cloneBareItem(value);
    }
  }
  return Object.freeze(output);
}
function normalizeComponentName(name) {
  const normalized = name.toLowerCase();
  if (normalized.startsWith("@")) {
    if (normalized === "@query-param") return fail(SignatureErrorCode.UnsupportedFeature, "@query-param is not supported");
    if (!derivedComponents.has(normalized)) return fail(SignatureErrorCode.UnsupportedFeature, `Unknown derived component ${normalized}`);
  } else if (!fieldNamePattern.test(normalized)) return fail(SignatureErrorCode.InvalidComponent, `Invalid field component ${name}`);
  return normalized;
}
function normalizeComponent(input) {
  return typeof input === "string" ? component(input) : component(input.name, input.parameters);
}
function validateComponent(value) {
  const entries = Object.entries(value.parameters);
  for (const [name, parameterValue] of entries) {
    if (unsupportedParameters.has(name)) fail(SignatureErrorCode.UnsupportedFeature, `${name} is not supported`);
    if (name !== "req" && name !== "key") fail(SignatureErrorCode.UnsupportedFeature, `Component parameter ${name} is not supported`);
    if (name === "req" && parameterValue !== true) fail(SignatureErrorCode.InvalidComponent, "req must be true");
    if (name === "key" && typeof parameterValue !== "string") fail(SignatureErrorCode.InvalidComponent, "key must be a string");
  }
  if (value.name.startsWith("@") && value.parameters.key !== void 0) fail(SignatureErrorCode.InvalidComponent, `key is invalid on derived component ${value.name}`);
}
function componentMap(value) {
  const output = /* @__PURE__ */ new Map();
  for (const [name, parameterValue] of Object.entries(value.parameters)) if (parameterValue !== void 0) output.set(name, parameterValue);
  return output;
}
function equivalentIdentity(input) {
  const ordered = Object.entries(input.parameters).filter((entry) => entry[1] !== void 0).sort(([left], [right]) => left.localeCompare(right));
  const parameters = /* @__PURE__ */ new Map();
  for (const [name, value] of ordered) if (value !== void 0) parameters.set(name, value);
  return serializeItem(input.name, parameters);
}
function normalizeComponents(inputs) {
  const output = [];
  const identities = /* @__PURE__ */ new Set();
  for (const input of inputs) {
    const value = normalizeComponent(input);
    const identity = equivalentIdentity(value);
    if (identities.has(identity)) fail(SignatureErrorCode.DuplicateComponent, `Duplicate component ${identity}`);
    identities.add(identity);
    output.push(value);
  }
  return Object.freeze(output);
}
function fieldsFromHeaders(headers) {
  const fields = [];
  headers.forEach((value, name) => fields.push(Object.freeze({
    name,
    value
  })));
  return Object.freeze(fields);
}
function copyFields(fields) {
  return Object.freeze(fields.map(({ name, value }) => {
    if (!fieldNamePattern.test(name)) fail(SignatureErrorCode.MalformedField, `Invalid field name ${name}`);
    const normalized = normalizeFieldValue(value);
    validateAscii(normalized, `Field ${name}`);
    return Object.freeze({
      name: name.toLowerCase(),
      value: normalized
    });
  }));
}
function isNativeRequest(message) {
  return typeof Request !== "undefined" && message instanceof Request;
}
function isNativeResponse(message) {
  return typeof Response !== "undefined" && message instanceof Response;
}
function snapshotRequest(message) {
  if (isNativeRequest(message)) return Object.freeze({
    kind: "request",
    method: message.method,
    targetUri: message.url,
    fields: fieldsFromHeaders(message.headers),
    trailers: Object.freeze([])
  });
  if (!fieldNamePattern.test(message.method)) fail(SignatureErrorCode.InvalidComponent, "Invalid request method");
  validateAscii(message.targetUri, "Target URI");
  if (message.requestTarget !== void 0) validateAscii(message.requestTarget, "Request target");
  return Object.freeze({
    kind: "request",
    method: message.method,
    targetUri: message.targetUri,
    requestTarget: message.requestTarget,
    fields: copyFields(message.fields),
    trailers: copyFields(message.trailers ?? [])
  });
}
function snapshotMessage(message) {
  if (isNativeRequest(message)) return snapshotRequest(message);
  if (isNativeResponse(message)) return Object.freeze({
    kind: "response",
    status: message.status,
    fields: fieldsFromHeaders(message.headers),
    trailers: Object.freeze([])
  });
  if (message.kind === "request") return snapshotRequest(message);
  if (!Number.isInteger(message.status) || message.status < 100 || message.status > 999) fail(SignatureErrorCode.InvalidComponent, "Invalid response status");
  return Object.freeze({
    kind: "response",
    status: message.status,
    fields: copyFields(message.fields),
    trailers: copyFields(message.trailers ?? []),
    request: message.request === void 0 ? void 0 : snapshotRequest(message.request)
  });
}
function normalizeFieldValue(value) {
  return value.replace(/\r\n[\t ]+/g, " ").replace(/^[\t ]+|[\t ]+$/g, "");
}
function validateAscii(value, location) {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code > 126 || code < 32 || code === 127) {
      if (code === 9) continue;
      fail(SignatureErrorCode.MalformedField, `${location} is not ASCII field content`);
    }
  }
}
function extractField(snapshot, name, trailers) {
  const values = (trailers ? snapshot.trailers : snapshot.fields).filter((field) => field.name.toLowerCase() === name).map((field) => normalizeFieldValue(field.value));
  if (values.length === 0) return fail(SignatureErrorCode.MissingField, `Missing field ${name}`);
  return values.join(", ");
}
function requestForComponent(snapshot, value) {
  if (value.parameters.req === void 0) return snapshot;
  if (snapshot.kind !== "response" || snapshot.request === void 0) return fail(SignatureErrorCode.InvalidComponent, "req requires a response with a related request");
  return snapshot.request;
}
function requestUrl(snapshot, name) {
  try {
    return new URL(snapshot.targetUri);
  } catch (error) {
    return fail(SignatureErrorCode.InvalidComponent, `${name} requires an absolute target URI`, error);
  }
}
function requestTarget(snapshot, name) {
  const url = requestUrl(snapshot, name);
  if (url.hash !== "") return fail(SignatureErrorCode.InvalidComponent, `${name} target URI cannot contain a fragment`);
  const schemeEnd = snapshot.targetUri.indexOf("://");
  if (schemeEnd === -1) return fail(SignatureErrorCode.InvalidComponent, `${name} requires an HTTP target URI`);
  const pathStart = snapshot.targetUri.indexOf("/", schemeEnd + 3);
  const queryStart = snapshot.targetUri.indexOf("?", schemeEnd + 3);
  const start = pathStart !== -1 && (queryStart === -1 || pathStart < queryStart) ? pathStart : queryStart;
  const pathEnd = queryStart === -1 ? snapshot.targetUri.length : queryStart;
  return Object.freeze({
    url,
    path: start === -1 || start === queryStart ? "/" : snapshot.targetUri.slice(start, pathEnd),
    query: queryStart === -1 ? "?" : snapshot.targetUri.slice(queryStart)
  });
}
function extractDerived(snapshot, name) {
  if (name === "@status") {
    if (snapshot.kind !== "response") return fail(SignatureErrorCode.InvalidComponent, "@status requires a response");
    return snapshot.status.toString();
  }
  if (snapshot.kind !== "request") return fail(SignatureErrorCode.InvalidComponent, `${name} requires a request`);
  if (name === "@method") return snapshot.method;
  const target = requestTarget(snapshot, name);
  switch (name) {
    case "@target-uri":
      return snapshot.targetUri;
    case "@authority":
      return target.url.host;
    case "@scheme":
      return target.url.protocol.slice(0, -1);
    case "@request-target":
      if (snapshot.requestTarget === void 0) return fail(SignatureErrorCode.UnsupportedFeature, "@request-target requires a descriptor requestTarget");
      return snapshot.requestTarget;
    case "@path":
      return target.path;
    case "@query":
      return target.query;
    default:
      return fail(SignatureErrorCode.UnsupportedFeature, `Unknown derived component ${name}`);
  }
}
function extractComponentValue(snapshot, value) {
  const selected = requestForComponent(snapshot, value);
  if (value.name.startsWith("@")) return extractDerived(selected, value.name);
  const fieldValue = extractField(selected, value.name, false);
  const key = value.parameters.key;
  if (key === void 0) return fieldValue;
  if (typeof key !== "string") return fail(SignatureErrorCode.InvalidComponent, "key must be a string");
  const member = parseRfc8941Dictionary(fieldValue, `field ${value.name}`).get(key);
  if (member === void 0) return fail(SignatureErrorCode.MissingField, `Field ${value.name} has no dictionary member ${key}`);
  return isInnerList(member) ? serializeInnerList(member) : serializeItem(member);
}
function buildSignatureBase(snapshot, components, signatureInput) {
  const lines = components.map((value) => `${serializeItem(value.name, componentMap(value))}: ${extractComponentValue(snapshot, value)}`);
  lines.push(`"@signature-params": ${serializeInnerList(signatureInput)}`);
  return encoder.encode(lines.join("\n"));
}
function assertAlgorithm(claimed, actual) {
  if (claimed !== void 0 && claimed !== actual) fail(SignatureErrorCode.AlgorithmMismatch, `Claimed algorithm ${String(claimed)} does not match ${actual}`);
}
function topLevelMemberCount(input) {
  let count = input.trim() === "" ? 0 : 1;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (const character of input) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && character === "\\") {
      escaped = true;
      continue;
    }
    if (character === '"') quoted = !quoted;
    if (quoted) continue;
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) count += 1;
  }
  return count;
}
function rawParameterCount(input) {
  let count = 0;
  let quoted = false;
  let escaped = false;
  for (const character of input) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && character === "\\") {
      escaped = true;
      continue;
    }
    if (character === '"') quoted = !quoted;
    if (!quoted && character === ";") count += 1;
  }
  return count;
}
function parsedParameterCount(dictionary) {
  let count = 0;
  for (const member of dictionary.values()) {
    count += member[1].size;
    if (isInnerList(member)) for (const item of member[0]) count += item[1].size;
  }
  return count;
}
function assertNoRfc9651Syntax(input, name) {
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && character === "\\") {
      escaped = true;
      continue;
    }
    if (character === '"') {
      quoted = !quoted;
      continue;
    }
    if (!quoted && (character === "@" || character === "%" && input[index + 1] === '"')) fail(SignatureErrorCode.UnsupportedFeature, `${name} uses an RFC 9651-only value`);
  }
}
function parseRfc8941Dictionary(input, name) {
  assertNoRfc9651Syntax(input, name);
  let dictionary;
  try {
    dictionary = parseDictionary(input);
  } catch (error) {
    return fail(SignatureErrorCode.MalformedField, `Malformed ${name}`, error);
  }
  assertRfc8941Dictionary(dictionary, name);
  return dictionary;
}
function parseStrictDictionary(input, name) {
  const dictionary = parseRfc8941Dictionary(input, name);
  if (topLevelMemberCount(input) !== dictionary.size) return fail(SignatureErrorCode.DuplicateLabel, `${name} has duplicate labels`);
  if (rawParameterCount(input) !== parsedParameterCount(dictionary)) return fail(SignatureErrorCode.MalformedField, `${name} has duplicate parameters`);
  return dictionary;
}
function assertRfc8941Dictionary(dictionary, name) {
  for (const member of dictionary.values()) {
    if (isInnerList(member)) for (const [value, parameters] of member[0]) {
      validateBareItem(value, name);
      for (const parameter of parameters.values()) validateBareItem(parameter, name);
    }
    else validateBareItem(member[0], name);
    for (const parameter of member[1].values()) validateBareItem(parameter, name);
  }
}
function parseSignatureDictionary(input) {
  const dictionary = parseStrictDictionary(input, "Signature");
  for (const member of dictionary.values()) if (isInnerList(member) || !(member[0] instanceof ArrayBuffer) || member[1].size !== 0) fail(SignatureErrorCode.MalformedField, "Signature members must be unparameterized byte sequences");
  return dictionary;
}
function parseSignatureInputDictionary(input) {
  const dictionary = parseStrictDictionary(input, "Signature-Input");
  for (const member of dictionary.values()) if (!isInnerList(member)) fail(SignatureErrorCode.MalformedField, "Signature-Input members must be inner lists");
  return dictionary;
}
function matchingLabels(left, right) {
  if (left.size !== right.size) return false;
  for (const label of left.keys()) if (!right.has(label)) return false;
  return true;
}
function selectedLabel(signatures, inputs, requested) {
  if (!matchingLabels(signatures, inputs)) return fail(SignatureErrorCode.LabelMismatch, "Signature and Signature-Input label sets differ");
  if (requested !== void 0) {
    if (!signatures.has(requested) || !inputs.has(requested)) return fail(SignatureErrorCode.LabelMismatch, `Label ${requested} is not present in both signature fields`);
    return requested;
  }
  if (signatures.size !== 1) return fail(SignatureErrorCode.LabelRequired, "An explicit label is required for multiple or mismatched signatures");
  const iterator = signatures.keys().next();
  if (iterator.done) return fail(SignatureErrorCode.MissingField, "Signature fields are empty");
  return iterator.value;
}
function parsedSignatureInput(member) {
  const components = [];
  for (const [name, parameters] of member[0]) {
    if (typeof name !== "string") return fail(SignatureErrorCode.MalformedField, "Component identifiers must be strings");
    if (name !== name.toLowerCase()) return fail(SignatureErrorCode.MalformedField, `Component identifier ${name} must be lowercase`);
    const values = {};
    for (const [parameterName, value] of parameters) values[parameterName] = validateBareItem(value, `Component parameter ${parameterName}`);
    components.push(component(name, values));
  }
  const normalized = normalizeComponents(components);
  return Object.freeze({
    value: member,
    components: normalized,
    parameters: parametersFromMap(member[1])
  });
}
function signatureBytes(member) {
  if (isInnerList(member) || !(member[0] instanceof ArrayBuffer)) return fail(SignatureErrorCode.MalformedField, "Invalid Signature member");
  return new Uint8Array(member[0].slice(0));
}
function getRequiredField(snapshot, name) {
  return extractField(snapshot, name, false);
}
function assertPolicyCoverage(components, parameters, policy, now) {
  const present = new Set(components.map(equivalentIdentity));
  for (const required of policy.requiredComponents) {
    const identity = equivalentIdentity(normalizeComponent(required));
    if (!present.has(identity)) fail(SignatureErrorCode.PolicyViolation, `Required component ${identity} is absent`);
  }
  for (const required of policy.requiredParameters) if (parameters[required] === void 0) fail(SignatureErrorCode.PolicyViolation, `Required parameter ${required} is absent`);
  const skew = policy.clockSkew ?? 0;
  if (!Number.isFinite(skew) || skew < 0) fail(SignatureErrorCode.PolicyViolation, "clockSkew must be non-negative");
  const created = parameters.created;
  const expires = parameters.expires;
  if (created !== void 0 && created > now + skew) fail(SignatureErrorCode.PolicyViolation, "Signature was created in the future");
  if (expires !== void 0 && expires < now - skew) fail(SignatureErrorCode.PolicyViolation, "Signature has expired");
  if (policy.maxAge !== void 0) {
    if (!Number.isFinite(policy.maxAge) || policy.maxAge < 0) fail(SignatureErrorCode.PolicyViolation, "maxAge must be non-negative");
    if (created === void 0) fail(SignatureErrorCode.PolicyViolation, "maxAge requires created");
    if (now - created > policy.maxAge + skew) fail(SignatureErrorCode.PolicyViolation, "Signature is too old");
  }
}
async function verifySignature(message, options) {
  const snapshot = snapshotMessage(message);
  const signatureHeader = getRequiredField(snapshot, "signature");
  const inputHeader = getRequiredField(snapshot, "signature-input");
  const signatures = parseSignatureDictionary(signatureHeader);
  const inputs = parseSignatureInputDictionary(inputHeader);
  const label = selectedLabel(signatures, inputs, options.label);
  const inputMember = inputs.get(label);
  const signatureMember = signatures.get(label);
  if (inputMember === void 0 || !isInnerList(inputMember) || signatureMember === void 0) return fail(SignatureErrorCode.LabelMismatch, `Incomplete signature ${label}`);
  const parsed = parsedSignatureInput(inputMember);
  const signature = signatureBytes(signatureMember);
  const base = buildSignatureBase(snapshot, parsed.components, parsed.value);
  const now = options.policy.now ?? Math.floor(Date.now() / 1e3);
  if (!Number.isFinite(now)) return fail(SignatureErrorCode.PolicyViolation, "now must be finite");
  assertPolicyCoverage(parsed.components, parsed.parameters, options.policy, now);
  const claimedAlgorithm = parsed.parameters.alg;
  if (claimedAlgorithm !== void 0 && !options.policy.algorithms.includes(claimedAlgorithm)) return fail(SignatureErrorCode.PolicyViolation, `Algorithm ${claimedAlgorithm} is not allowed`);
  const untrustedCandidate = Object.freeze({
    label,
    algorithm: claimedAlgorithm,
    components: parsed.components,
    parameters: copyParameters(parsed.parameters),
    signature: signature.slice()
  });
  let verifier;
  try {
    verifier = await options.resolveVerifier(untrustedCandidate, Object.freeze({ now }));
  } catch (error) {
    return fail(SignatureErrorCode.ResolverFailed, "Verifier resolution failed", error);
  }
  if (!options.policy.algorithms.includes(verifier.algorithm)) return fail(SignatureErrorCode.PolicyViolation, `Algorithm ${verifier.algorithm} is not allowed`);
  assertAlgorithm(claimedAlgorithm, verifier.algorithm);
  if (!await verifier.verify(base.slice(), signature.slice())) return fail(SignatureErrorCode.VerificationFailed, "Signature verification failed");
  const verified = Object.freeze({
    verifier,
    label,
    algorithm: verifier.algorithm,
    components: parsed.components,
    parameters: parsed.parameters,
    signature: signature.slice()
  });
  if (options.policy.validate !== void 0) {
    if (await options.policy.validate(verified) === false) return fail(SignatureErrorCode.PolicyViolation, "Signature rejected by policy");
  }
  return verified;
}
var webcrypto = Object.freeze({
  signer: createWebCryptoSigner,
  verifier: createWebCryptoVerifier
});

// ../../../../tmp/shop-lib/node_modules/jsonwebkey-thumbprint/dist/index.mjs
var jwkThumbprintPreCompute = (jwk) => {
  const encoder2 = new TextEncoder();
  switch (jwk.kty) {
    // Defined in Section 3.2 of RFC 7638
    case "EC":
      return encoder2.encode(
        `{"crv":"${jwk.crv}","kty":"EC","x":"${jwk.x}","y":"${jwk.y}"}`
      );
    // Defined in Appendix A.3 of RFC 8037
    case "OKP":
      return encoder2.encode(`{"crv":"${jwk.crv}","kty":"OKP","x":"${jwk.x}"}`);
    // Defined in Section 3.2 of RFC 7638
    case "RSA":
      return encoder2.encode(`{"e":"${jwk.e}","kty":"RSA","n":"${jwk.n}"}`);
    default:
      throw new Error("Unsupported key type");
  }
};
var jwkThumbprint = async (jwk, hash, decode) => {
  const precomputed = jwkThumbprintPreCompute(jwk);
  const hashValue = await hash(precomputed);
  return decode(hashValue);
};

// ../../../../tmp/shop-lib/node_modules/web-bot-auth/dist/index.mjs
function discoveryType(value) {
  const typeName = value === void 0 ? "directory" : String(value);
  if (typeName === "directory") return "directory";
  if (typeName === "jwks_uri" || typeName === "cimd") return typeName;
  throw new Error(`unsupported Signature-Agent type ${typeName}`);
}
function validateDiscoveryURI(uri, type) {
  const url = new URL(uri);
  if (type === "directory") {
    if (url.protocol === "http:" || url.protocol === "https:") return;
    throw new Error("directory Signature-Agent must use http or https");
  }
  if (url.protocol !== "https:") throw new Error(`${type} Signature-Agent must use https`);
}
function parseSignatureAgentHeader(header) {
  try {
    const dictionary = parseDictionary(header);
    if (dictionary.size === 0) throw new Error("Signature-Agent header must not be empty");
    const entries = [];
    for (const [label, value] of dictionary) {
      const [uri, params] = value;
      if (typeof uri !== "string") throw new Error("Signature-Agent values must be strings");
      const type = discoveryType(params.get("type"));
      validateDiscoveryURI(uri, type);
      entries.push({
        label,
        uri,
        type
      });
    }
    return {
      kind: "current",
      entries
    };
  } catch (dictionaryError) {
    try {
      const [uri] = parseItem(header);
      if (typeof uri !== "string") throw new Error("legacy Signature-Agent must be a string", { cause: dictionaryError });
      validateDiscoveryURI(uri, "directory");
      return {
        kind: "legacy",
        entries: [{
          label: "",
          uri,
          type: "directory"
        }]
      };
    } catch (itemError) {
      throw new Error(`failed to parse Signature-Agent header: ${errorMessage(dictionaryError)}; ${errorMessage(itemError)}`, { cause: itemError });
    }
  }
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
var HTTP_MESSAGE_SIGNATURE_TAG = "web-bot-auth";
var SIGNATURE_AGENT_HEADER = "signature-agent";
function policyError(message) {
  throw new SignatureError(SignatureErrorCode.PolicyViolation, message);
}
function seconds(date, name) {
  const milliseconds = date.getTime();
  if (!Number.isFinite(milliseconds)) return policyError(`${name} must be a valid date`);
  return Math.floor(milliseconds / 1e3);
}
function base64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}
function base64Url(bytes) {
  return base64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeBase64(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const remainder = normalized.length % 4;
  if (remainder === 1) return void 0;
  const padded = normalized + "=".repeat((4 - remainder) % 4);
  try {
    return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
  } catch {
    return;
  }
}
function validateNonce(nonce) {
  if (typeof nonce !== "string") return false;
  const decoded = decodeBase64(nonce);
  return decoded !== void 0 && decoded.length === 64 && (base64(decoded) === nonce || base64Url(decoded) === nonce);
}
function requestHeader(request, name) {
  if ("kind" in request) {
    const values = request.fields.filter((field) => field.name.toLowerCase() === name).map((field) => field.value.trim());
    return values.length === 0 ? void 0 : values.join(", ");
  }
  return request.headers.get(name) ?? void 0;
}
function hasExactBareTarget(components) {
  return components.some(({ name, parameters }) => (name === "@authority" || name === "@target-uri") && Object.keys(parameters).length === 0);
}
function verifiedSignatureAgent(request, components) {
  const header = requestHeader(request, SIGNATURE_AGENT_HEADER);
  if (header === void 0) return void 0;
  const parsed = parseSignatureAgentHeader(header);
  if (parsed.kind === "legacy") {
    if (!components.some(({ name, parameters }) => name === "signature-agent" && Object.keys(parameters).length === 0)) return policyError(`signature must cover ${SIGNATURE_AGENT_HEADER}`);
    const entry2 = parsed.entries[0];
    if (entry2 === void 0) return policyError("Signature-Agent is empty");
    return Object.freeze({ ...entry2 });
  }
  const keys = components.flatMap(({ name, parameters }) => {
    const entries = Object.entries(parameters);
    return name === "signature-agent" && entries.length === 1 && typeof parameters.key === "string" ? [parameters.key] : [];
  });
  if (keys.length !== 1) return policyError(`signature must cover exactly one ${SIGNATURE_AGENT_HEADER} member`);
  const entry = parsed.entries.find((candidate) => candidate.label === keys[0]);
  if (entry === void 0) return policyError(`Signature-Agent has no member ${keys[0]}`);
  return Object.freeze({ ...entry });
}
function profileCandidate(request, candidate) {
  const { algorithm, parameters, components } = candidate;
  if (algorithm !== "ed25519" && algorithm !== "rsa-pss-sha512") return policyError("signed algorithm is missing or unsupported");
  const keyid2 = parameters.keyid;
  if (typeof keyid2 !== "string" || keyid2 === "") return policyError("keyid must be a non-empty string");
  if (parameters.tag !== "web-bot-auth") return policyError(`tag must be '${HTTP_MESSAGE_SIGNATURE_TAG}'`);
  const created = parameters.created;
  const expires = parameters.expires;
  if (typeof created !== "number" || typeof expires !== "number") return policyError("created and expires must be integers");
  if (created > expires) return policyError("created must not be after expires");
  if (parameters.nonce !== void 0 && !validateNonce(parameters.nonce)) return policyError("nonce must be canonical base64 or unpadded base64url encoding of 64 bytes");
  if (!hasExactBareTarget(components)) return policyError("signature must cover bare @authority or bare @target-uri");
  const agent = verifiedSignatureAgent(request, components);
  return Object.freeze({
    keyid: keyid2,
    algorithm,
    signatureAgent: agent
  });
}
async function verify(request, options) {
  const algorithms = options.algorithms ?? ["ed25519", "rsa-pss-sha512"];
  const now = seconds(options.now ?? /* @__PURE__ */ new Date(), "now");
  let selected;
  const verified = await verifySignature(request, {
    label: options.label,
    policy: {
      algorithms,
      requiredComponents: [],
      requiredParameters: [
        "created",
        "expires",
        "keyid",
        "alg",
        "tag"
      ],
      maxAge: options.maxAge ?? 86400,
      clockSkew: options.clockSkew ?? 0,
      now
    },
    async resolveVerifier(candidate) {
      const profile = profileCandidate(request, candidate);
      selected = profile;
      const verifier = await options.resolver(profile);
      if (verifier.keyid !== profile.keyid) return policyError("resolved verifier keyid does not match signed keyid");
      return verifier;
    }
  });
  if (selected === void 0) return policyError("signature candidate was not resolved");
  const authenticatedCreated = verified.parameters.created;
  const authenticatedExpires = verified.parameters.expires;
  if (typeof authenticatedCreated !== "number" || typeof authenticatedExpires !== "number") return policyError("authenticated signature lacks timestamps");
  const result = Object.freeze({
    ...verified,
    keyid: selected.keyid,
    created: /* @__PURE__ */ new Date(authenticatedCreated * 1e3),
    expires: /* @__PURE__ */ new Date(authenticatedExpires * 1e3),
    tag: HTTP_MESSAGE_SIGNATURE_TAG,
    nonce: verified.parameters.nonce,
    signatureAgent: selected.signatureAgent
  });
  if (options.validate !== void 0 && await options.validate(result) === false) return policyError("signature rejected by profile validation");
  return result;
}

// ../../../../tmp/shop-lib/node_modules/web-bot-auth/dist/crypto.mjs
function base64Url2(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function keyid(jwk) {
  return jwkThumbprint(jwk, (value) => crypto.subtle.digest("SHA-256", value), base64Url2);
}
function jwkAlgorithm(jwk) {
  if (jwk.kty === "OKP" && jwk.crv === "Ed25519") {
    if (jwk.alg !== void 0 && jwk.alg !== "EdDSA") throw new Error("Ed25519 JWK alg must be EdDSA when present");
    return "ed25519";
  }
  if (jwk.kty === "RSA" && jwk.alg === "PS512") return "rsa-pss-sha512";
  throw new Error("JWK must be Ed25519 or RSA-PSS/SHA-512");
}
function importAlgorithm(algorithm) {
  return algorithm === "ed25519" ? { name: "Ed25519" } : {
    name: "RSA-PSS",
    hash: "SHA-512"
  };
}
function publicJwk(jwk, algorithm) {
  if (algorithm === "ed25519") return {
    kty: "OKP",
    crv: "Ed25519",
    alg: "EdDSA",
    x: jwk.x
  };
  return {
    kty: "RSA",
    alg: "PS512",
    e: jwk.e,
    n: jwk.n
  };
}
async function verifierFromJWK(jwk) {
  const algorithm = jwkAlgorithm(jwk);
  const key = await crypto.subtle.importKey("jwk", publicJwk(jwk, algorithm), importAlgorithm(algorithm), false, ["verify"]);
  const verifier = webcrypto.verifier(key);
  if (verifier.algorithm !== algorithm) throw new Error("imported CryptoKey algorithm does not match JWK");
  return Object.freeze({
    algorithm,
    keyid: await keyid(jwk),
    verify(data, signature) {
      return verifier.verify(data, signature);
    }
  });
}
export {
  verifierFromJWK,
  verify
};
