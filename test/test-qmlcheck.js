/*
 * test/test-qmlcheck.js - the server's check of a screen saver's QML against
 * the QtQuick it imports and the TV's own (lib/qmlcheck), for AnimatedImage's
 * speed and webOS 6.
 *
 * Strict ES5: runs on node 0.12.
 */
var assert = require('assert');
var qmlcheck = require('../server/lib/qmlcheck');

console.log('Running test-qmlcheck.js ...');

var flagged = qmlcheck.problem('import QtQuick 2.4\nItem {\n    AnimatedImage { speed: 2 }\n}\n', 'main.qml', 9);
assert.ok(flagged && /line 3: speed needs QtQuick 2\.11/.test(flagged), 'speed under QtQuick 2.4: ' + flagged);
flagged = qmlcheck.problem('import QtQuick 2.4\n/* a\n   GIF */\nAnimatedImage {\n    source: "a.gif"\n    speed: 2\n}\n', 'main.qml', 9);
assert.ok(flagged && /line 6: speed/.test(flagged), 'on a line of its own, named by it: ' + flagged);
assert.strictEqual(qmlcheck.problem('import QtQuick 2.12\nAnimatedImage { speed: 2 }\n', 'main.qml', 9), null, 'allowed from 2.11');
assert.strictEqual(qmlcheck.problem('import QtQuick 2.4\nItem {\n    property real speed: 2\n    Star { speed: 3 }\n' +
  '    AnimatedImage { property real speed: 1; Star { speed: 4 } }\n}\n', 'main.qml', 9), null, 'any other type\'s own speed');
assert.strictEqual(qmlcheck.problem('import QtQuick 2.12\nItem {\n}\n', 'main.qml', 6), null, 'QtQuick 2.12 on webOS 6');
assert.strictEqual(qmlcheck.QTQUICK_BY_WEBOS[6], 12);
console.log('  ✓ AnimatedImage\'s speed needs QtQuick 2.11, any other type\'s own is not flagged, webOS 6 has 2.12');

console.log('test-qmlcheck.js passed');
