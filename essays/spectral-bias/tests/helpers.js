const path = require('path');
const order = require('../src/order.json');
let loaded = false;
exports.load = () => {
  if (!loaded) {
    globalThis.AP = Object.assign(globalThis.AP || {}, { D: require('../src/data.json') });
    for (const f of order.numerics.filter((n) => n.endsWith('.js'))) require(path.join(__dirname, '..', 'src', f));
    loaded = true;
  }
  return globalThis.AP;
};
