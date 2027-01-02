/* eslint global-require:off, no-restricted-properties:off */

/**
 * @file util
 * @description
 * This module contains useful utility functions used throughout the server.
 * @requires node:path
 * @requires node:fs
 * @requires node:crypto
 * @requires node:os
 * @requires moment
 * @requires debug
 * @requires csvtojson
 */

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');

const moment = require('moment');
const debug = require('debug')('bhima:util');
const { parse } = require('csv/sync');
const { randomUUID } = require('node:crypto');

exports.take = take;
exports.loadModuleIfExists = requireModuleIfExists;
exports.format = require('util').format;

exports.isDate = isDate;
exports.isString = isString;
exports.calculateAge = calculateAge;
exports.renameKeys = renameKeys;

exports.roundDecimal = roundDecimal;
exports.loadDictionary = loadDictionary;
exports.stringToNumber = stringToNumber;
exports.convertStringToNumber = convertStringToNumber;
exports.formatCsvToJson = formatCsvToJson;
exports.createDirectory = createDirectory;

exports.median = median;
exports.convertToNumericArray = convertToNumericArray;
exports.tempFilePath = tempFilePath;

// Source - https://stackoverflow.com/a/13653180
// Posted by Gambol, modified by community. See post 'Timeline' for change history
// Retrieved 2026-08-04, License - CC BY-SA 4.0
exports.isUuid = value => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return re.test(value);
};

// NOTE(@jniles) - this is a quick and dirty check for a hex UUID.  It
// is possible to craft a text name that matches this which is not a UUID,
// but it is unlikely to occur in practice.
exports.isHexUuid = value => {
  const re = /^[0-9a-f]{32}$/i;
  return re.test(value);
};

exports.omit = omit;
exports.groupBy = groupBy;
exports.pick = pick;

/**
 * @param {...any} keys
 * @function take
 * @description
 * Creates a filter to be passed to a Array.map() function.  This filter will
 * flatten an array of JSONs in to an array of arrays with values matching the
 * keys specified as arguments, in the order that they are specified.
 * @returns {Function} filter - a filtering function to that will convert an
 *   object to an array with the given keys.
 * @example
 *
 * var array = [{
 *   id: 1,
 *   season: 'summer',
 * }, {
 *   id : 2,
 *   season : 'winter'
 * }, {
 *   id : 3,
 *   season : 'fall'
 * }];
 *
 * // take the ids from the JSON array
 * var filter = take('id');
 * var ids = _.flatMap(array, filter); // returns [1, 2, 3];
 * var ids = _.map(array, filter); // returns [ [1], [2], [3]];
 *
 * // take both the id and the season properties from the array
 * var filter = take('id', 'season');
 * var arrs = _.map(array, filter); // returns [[1, 'summer], [2, 'winter'], [3, 'fall']]
 */
function take(...keys) {
  // get the arguments as an array
  // return the filter function
  return obj => keys.map(key => obj[key]);
}

/**
 * @param moduleName
 * @function requireModuleIfExists
 * @description load a module if it exists
 */
function requireModuleIfExists(moduleName) {
  try {
    require(moduleName);
    debug(`Dynamically loaded ${moduleName}.`);
  } catch {
    return false;
  }

  return true;
}

/**
 * @param value
 * @function isDate
 * @description
 * Checks if the value is a JS date.
 */
function isDate(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

/**
 * @function roundDecimal
 * @description
 * Round a decimal to a certain precision.
 * @param {number} number
 * @param {number} precision
 */
function roundDecimal(number, precision = 4) {
  const base = 10 ** precision;
  return Math.round(number * base) / base;
}

/**
 * @function loadDictionary
 * @description
 * Either returns a cached version of the dictionary, or loads the dictionary
 * into the cache and returns it.
 * @param {string} key - either 'fr' or 'en'
 * @param dictionaries
 */
function loadDictionary(key, dictionaries = {}) {
  const dictionary = dictionaries[key];
  if (dictionary) { return dictionary; }

  dictionaries[key] = require(path.resolve(__dirname, `../../client/i18n/${key}.json`));
  return dictionaries[key];
}

/**
 * @function stringToNumber
 * @description
 * convert string number to number
 * @param {string} x
 */
function stringToNumber(x) {
  const parsed = Number(x);
  if (Number.isNaN(parsed)) { return x; }
  return parsed;
}

/**
 * @function convertStringToNumber
 * @description
 * look into an object and convert each string number to number if it is possible
 * @param {object} obj An object in which we want to convert value of each property into the correct type
 */
function convertStringToNumber(obj) {
  Object.keys(obj).forEach(property => {
    obj[property] = stringToNumber(obj[property]);
  });
  return obj;
}

/**
 * @param value
 * @function isString
 * @description
 * Helper method to determine if a value is a string.
 */
function isString(value) {
  return typeof value === 'string';
}

/**
 * @param objs
 * @param newKeys
 * @function renameKeys
 * @description
 * Rename an object's keys.
 */
function renameKeys(objs, newKeys) {
  const formatedKeys = isString(newKeys) ? JSON.parse(newKeys) : newKeys;

  // if an array of objects, rename each object
  if (Array.isArray(objs)) {
    return objs.map(o => renameObjectKeys(o, formatedKeys));
  }
  return renameObjectKeys(objs, formatedKeys);
}

/**
 *
 * @param obj
 * @param newKeys
 */
function renameObjectKeys(obj, newKeys) {
  const keyValues = Object.keys(obj).map(key => {
    const newKey = newKeys[key] || key;
    return { [newKey] : obj[key] };
  });

  return Object.assign({}, ...keyValues);
}

/**
 * @function detectCsvDelimiter
 * @description
 * Excel writes CSV files with commas in English, but with semicolons in French, and its "text" files have tabs.
 * Returns the delimiter that is the most used in the line of the headers.
 * @param {string} content - the content of the CSV file
 * @returns {string} the delimiter, a comma by default
 */
function detectCsvDelimiter(content) {
  const [headers] = content.trimStart().split(/\r?\n/);

  // ignore the delimiters that are part of a quoted header
  const unquoted = headers.replace(/"[^"]*"/g, '');
  const count = (delimiter) => unquoted.split(delimiter).length - 1;

  return [',', ';', '\t'].reduce((best, delimiter) => (count(delimiter) > count(best) ? delimiter : best));
}

/**
 * @function formatCsvToJson
 * @description
 * Converts a csv file to a json.  The values can be separated by commas, semicolons or tabs.
 * @param {string} filePath - the path to the CSV file on disk
 * @returns {Promise} return a promise resolving in an array of row objects
 */
async function formatCsvToJson(filePath) {
  const content = fs.readFileSync(path.resolve(filePath), 'utf8');
  const delimiter = detectCsvDelimiter(content);

  // when the comma is not the delimiter, it is used for the decimals: 12,5 => 12.5
  const formatDecimal = (value, context) => {
    const isDecimal = !context.header && /^-?\d+,\d+$/.test(value.trim());
    return isDecimal ? value.replace(',', '.') : value;
  };

  // columns: true uses the first row as headers and returns an array of
  // objects, matching csvtojson()'s default behaviour.
  const rows = parse(content, {
    bom : true,
    columns : true,
    delimiter,
    skip_empty_lines : true,
    trim : true,
    cast : delimiter === ',' ? false : formatDecimal,
  });

  return rows;
}

// calculate an age from a year
/**
 *
 * @param dob
 */
function calculateAge(dob) {
  return moment().diff(dob, 'years');
}

/**
 *
 * @param dirPath
 */
function createDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive : true });
}

/**
 * @function median
 * @description
 * Returns the median of the values in an array.
 * The median off an array is the middle value of the
 * sorted array (or average of the two values bracketing
 * the middle of an array with an even number of entries).
 *
 * If the array is empty, return null!
 * @param {Array} arrayIn - the array of values (not changed)
 * @returns {number} returns the median value of the array
 */
function median(arrayIn) {
  if (!arrayIn.length) return null;
  // Sort the array numerically using a comparator function.
  // By default, JavaScript's sort() method sorts elements as strings,
  // which can lead to incorrect results for numeric arrays.
  // The comparator (a, b) => a - b ensures proper numeric sorting.
  const array = [...arrayIn].sort((a, b) => a - b);
  const len = array.length;
  const mid = Math.floor(len / 2);
  return len % 2
    ? array[mid]
    : (array[mid - 1] + array[mid]) / 2;
}

/**
 * @function uuid
 * @description
 * A replacement for the uuid function that renders UUIDs in the same format
 * as the BUID() MySQL function.
 * @returns {string} - a version 4 UUID
 */
exports.uuid = () => randomUUID();

/**
 * @param date
 * @function getPeriodIdForDate
 * @description
 * This function gets the BHIMA formated period given a date object and
 * returns it.  Since periods can be zero-prefixed, it is a string.
 * @returns {string} the period_id
 */
exports.getPeriodIdForDate = (date) => {
  const month = date.getMonth() + 1;
  const monthStr = month.toString().length === 1
    ? `0${month}` : `${month}`;

  return `${date.getFullYear()}${monthStr}`;
};

/**
 * Format a Date or date string as "YYYY-MM-DD" (local date).
 * @param {Date|string|number} input - Date object, date string, or timestamp.
 * @returns {string|null} - Formatted date or null if input is invalid.
 */
exports.formatDateString = (input) => {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

/**
 * @function convertToNumericArray
 * @description
 * Converts a given input into an array of numbers.
 * - If the input is falsy (e.g., null, undefined, ''), returns an empty array.
 * - If the input is already an array, it converts each element to a number.
 * - If the input is a single value, it converts it to a number and wraps it in an array.
 * @param {*} param - The value or array of values to convert.
 * @returns {number[]} An array of numbers.
 */
function convertToNumericArray(param) {
  if (!param) return [];
  return Array.isArray(param) ? param.map(Number) : [Number(param)];
}

/**
 * @function tempFilePath
 * @description
 * Generates a unique path inside the OS temp directory, optionally with a
 * specific file name or extension. Mirrors the bits of tempy.file() this
 * codebase actually uses, without pulling in the dependency.
 * @param {object} [options]
 * @param {string} [options.name] - an exact file name to use (e.g. 'barcodes.csv')
 * @param {string} [options.extension] - an extension to append to a random name (e.g. 'pdf')
 * @returns {string} absolute path to a (not-yet-created) temp file
 */
function tempFilePath({ name, extension } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bhima-'));

  if (name) {
    return path.join(dir, name);
  }

  const randomName = crypto.randomBytes(16).toString('hex');
  const fileName = extension ? `${randomName}.${extension}` : randomName;
  return path.join(dir, fileName);
}


/**
 *
 * @param obj
 * @param purgeKeys
 */
function omit(obj, purgeKeys) {
  const purgeKeySet = new Set(purgeKeys);

  return Object.fromEntries(
    Object.entries(obj).filter(([key]) => !purgeKeySet.has(key))
  );
}

/**
 * Groups array elements by a property value.
 * @param {Array} array
 * @param {string} key
 * @returns {object}
 */
function groupBy(array, key) {
  return array.reduce((groups, item) => {
    const value = item[key];

    (groups[value] ??= []).push(item);

    return groups;
  }, {});
}

/**
 * Creates a new object containing only the properties specified in the provided array of keys.
 * This performs a shallow pick; if a property value is an object or array, 
 * it will be passed by reference.
 * @param {object} obj - The source object to extract properties from.
 * @param {string[]} keys - An array of strings representing the keys to include.
 * @returns {object} A new object containing only the selected keys that exist in the source.
 * @example
 * const user = { id: 1, name: 'Alice', email: 'alice@example.com' };
 * const picked = pick(user, ['id', 'name']);
 * // returns { id: 1, name: 'Alice' }
 */
function pick(obj, keys) {
  return Object.fromEntries(
    Object.entries(obj).filter(([key]) => keys.includes(key))
  );
}

