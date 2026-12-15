const fs = require('fs');
const util = require('../../util');

// test equality
/**
 *
 * @param a
 * @param b
 * @param options
 */
function equal(a, b, options) {
  if (a === b) {
    return options.fn(this);
  }
  return options.inverse(this);
}

// great than
/**
 *
 * @param a
 * @param b
 * @param options
 */
function gt(a, b, options) {
  if (a >= b) {
    return options.fn(this);
  }
  return options.inverse(this);
}

// between
/**
 *
 * @param a
 * @param b
 * @param c
 * @param options
 */
function between(a, b, c, options) {
  if (a >= b && a <= c) {
    return options.fn(this);
  }
  return options.inverse(this);
}

// less than
/**
 *
 * @param a
 * @param b
 * @param options
 */
function lt(a, b, options) {
  if (a < b) {
    return options.fn(this);
  }
  return options.inverse(this);
}

/**
 *
 * @param val
 * @param symbol
 */
function ignoreNan(val, symbol) {
  const isNumber = (val >= 0 || val < 0);
  return isNumber ? `${util.roundDecimal(val, 2)} ${symbol}` : '';
}

// test inequality
/**
 *
 * @param a
 * @param b
 * @param options
 */
function inequal(a, b, options) {
  if (a !== b) {
    return options.fn(this);
  }
  return options.inverse(this);
}

// test File Exit
/**
 *
 * @param a
 * @param b
 * @param options
 */
function fileExist(a, b, options) {
  try {
    fs.statSync(`${a}${b}`);
    return options.fn(this);

  } catch {
    return options.inverse(this);
  }
}

exports.equal = equal;
exports.gt = gt;
exports.lt = lt;
exports.between = between;
exports.ignoreNan = ignoreNan;
exports.inequal = inequal;
exports.fileExist = fileExist;
