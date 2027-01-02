const {mock, describe, it, after }= require('node:test');
const assert = require('node:assert/strict');

const util = require('../../server/lib/util');

describe('test/server-unit/numberToText', () => {
  const en = require('../../client/src/i18n/en/numbers.json');
  const fr = require('../../client/src/i18n/fr/numbers.json');

  // mock translation dictionaries
  const dictionaries = { en, fr };

  const currencies = {
    fr : { usd : 'Dollars', fc : 'Franc Congolais' },
    en :  { usd : 'Dollars', fc : 'Congolese francs' },
  };

  mock.method(util, 'loadDictionary', lang => (lang === 'fr' ? fr : en));

  const { convert } = require('../../server/lib/NumberToText');

  after(() => {
    mock.reset();
  })

  it(`the number 1 in English and USD correctly renders 'One dollar'.`, () => {
    const input = 1;
    const expected = `One  ${currencies.en.usd}`;
    const convertedNumber = convert(input, 'en', currencies.en.usd, dictionaries.en);
    assert.equal(convertedNumber, expected, `The converted number should be '${expected}' but got '${convertedNumber}'`);
  });

  it(`the number 1 in French and FC correctly renders 'Un Franc Congolais'.`, () => {
    const input = 1;
    const expected = `Un  ${currencies.fr.fc}`;
    const convertedNumber = convert(input, 'fr', currencies.fr.fc, dictionaries.fr);
    assert.equal(convertedNumber, expected, `The converted number should be '${expected}' but got '${convertedNumber}'`);
  });

  it(`a negative number is provided, it absolute value eill be used instead.`, () => {
    const input = -10;
    const expected = `Dix  ${currencies.fr.fc}`;
    const convertedNumber = convert(input, 'fr', currencies.fr.fc, dictionaries.fr);
    assert.equal(convertedNumber, expected, `The converted number should be '${expected}' but got '${convertedNumber}'`);
  });

  it(`an unknown currency is provided, undefined will be used as default value.`, () => {
    const input = -10;
    const expected = `Dix  ${currencies.fr.x}`;
    const convertedNumber = convert(input, 'fr', currencies.fr.x, dictionaries.fr);

    assert.equal(convertedNumber, expected, `The converted number should be '${expected}' but got '${convertedNumber}'`);
  });

  it(`a null number will be interpreted as 0.`, () => {
    const input = null;
    const expected = `Zéro ${currencies.fr.usd}`;
    const convertedNumber = convert(input, 'fr', currencies.fr.usd, dictionaries.fr);

    assert.equal(convertedNumber, expected, `The converted number should be '${expected}' but got '${convertedNumber}'`);
  });

  // ignores the number of spaces between words
  const normalize = text => text.replace(/\s+/g, ' ').trim();

  it(`reads the cents of an amount instead of rounding it to a whole number.`, () => {
    assert.equal(normalize(convert(12.75, 'en', currencies.en.usd)), 'Twelve point Seventy-Five Dollars');
    assert.equal(normalize(convert(12.75, 'fr', currencies.fr.usd)), 'Douze virgule Septante-Cinq Dollars');
    assert.equal(normalize(convert(0.4, 'en', currencies.en.usd)), 'Zero point Four Dollars');
  });

  it(`does not read more than two decimals.`, () => {
    assert.equal(normalize(convert(12.754, 'en', currencies.en.usd)), 'Twelve point Seventy-Five Dollars');
    assert.equal(normalize(convert(12.999, 'en', currencies.en.usd)), 'Thirteen Dollars');
  });

  it(`makes a difference between 10.05 and 10.5.`, () => {
    assert.equal(normalize(convert(10.05, 'en', currencies.en.usd)), 'Ten point Zero Five Dollars');
    assert.equal(normalize(convert(10.5, 'en', currencies.en.usd)), 'Ten point Five Dollars');
  });
});
