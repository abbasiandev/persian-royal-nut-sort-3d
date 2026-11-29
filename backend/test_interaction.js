// Unit test for Nut Sort 3D interaction, UX enhancements, and game logic
const assert = require('assert');

// 1. Test Persian Digits Converter
function toPersianDigits(num) {
    if (num === null || num === undefined) return '';
    const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return String(num).replace(/[0-9]/g, d => faDigits[parseInt(d, 10)]);
}
assert.strictEqual(toPersianDigits(1234567890), '۱۲۳۴۵۶۷۸۹۰');
assert.strictEqual(toPersianDigits('مرحله 4'), 'مرحله ۴');
console.log('✅ Persian digits converter verified: 1234567890 ->', toPersianDigits(1234567890));

// 2. Test Camera Framing Formula
function computeCameraZ(boltCount, aspect) {
    const count = Math.max(3, boltCount || 4);
    const boltSpan = (count - 1) * 1.35 + 2.4;
    const vFovTan = Math.tan((45 * Math.PI) / 360); // 0.41421
    const reqZforWidth = (boltSpan * 0.5) / (vFovTan * Math.max(0.4, aspect));
    const reqZforHeight = 4.2 / vFovTan;
    return Math.max(7.5, Math.max(reqZforWidth, reqZforHeight));
}
// 4 bolts on desktop (16:9)
const zDesktop = computeCameraZ(4, 1.77);
assert(zDesktop >= 7.5, 'Desktop Z distance must be at least 7.5');
// 8 bolts on mobile portrait (9:19.5 ~ 0.46)
const zMobile8 = computeCameraZ(8, 0.46);
assert(zMobile8 > zDesktop, 'Mobile 8-bolt Z distance must scale up to fit all bolts');
console.log('✅ Dynamic camera framing verified: Desktop z =', zDesktop.toFixed(2), '| Mobile 8-bolt z =', zMobile8.toFixed(2));

// 3. Test Valid Drop Target Highlighting
const STACK_MAX = 4;
const mockBolts = [
    { boltIndex: 0, stack: [{ colorKey: 'TURQUOISE' }, { colorKey: 'SAFFRON' }], isCompleted: false },
    { boltIndex: 1, stack: [{ colorKey: 'SAFFRON' }], isCompleted: false },
    { boltIndex: 2, stack: [{ colorKey: 'EMERALD' }], isCompleted: false },
    { boltIndex: 3, stack: [], isCompleted: false },
    { boltIndex: 4, stack: [{ colorKey: 'SAFFRON' }, { colorKey: 'SAFFRON' }, { colorKey: 'SAFFRON' }, { colorKey: 'SAFFRON' }], isCompleted: true }
];

function getValidDestinations(sourceBoltIndex, matchColor, bolts) {
    return bolts.filter(b => {
        if (b.boltIndex === sourceBoltIndex) return false;
        if (b.isCompleted) return false;
        if (b.stack.length >= STACK_MAX) return false;
        return (b.stack.length === 0 || b.stack[b.stack.length - 1].colorKey === matchColor);
    }).map(b => b.boltIndex);
}

// If Bolt 1 (SAFFRON) is selected:
const validForSaffron = getValidDestinations(1, 'SAFFRON', mockBolts);
assert.deepStrictEqual(validForSaffron, [0, 3], 'Bolts 0 (SAFFRON on top) and 3 (empty) must be valid destinations');
console.log('✅ Valid destination highlighting verified: Valid for SAFFRON =', validForSaffron);

// 4. Test Smart Switch Selection Logic
function handleSelectionClick(currentSelectedIndex, clickedBoltIndex, bolts) {
    const clickedBolt = bolts[clickedBoltIndex];
    if (currentSelectedIndex === null) {
        return { action: 'SELECT', boltIndex: clickedBoltIndex };
    }
    if (currentSelectedIndex === clickedBoltIndex) {
        return { action: 'DESELECT' };
    }

    const sourceBolt = bolts[currentSelectedIndex];
    const matchColor = sourceBolt.stack[sourceBolt.stack.length - 1].colorKey;
    const availableSpace = STACK_MAX - clickedBolt.stack.length;
    const canAccept = (availableSpace > 0) && (
        clickedBolt.stack.length === 0 || 
        clickedBolt.stack[clickedBolt.stack.length - 1].colorKey === matchColor
    );

    if (canAccept && !clickedBolt.isCompleted) {
        return { action: 'MOVE', from: currentSelectedIndex, to: clickedBoltIndex };
    } else if (clickedBolt.stack.length > 0 && !clickedBolt.isCompleted) {
        // Smart Switch Selection!
        return { action: 'SWITCH_SELECT', newBoltIndex: clickedBoltIndex };
    } else {
        return { action: 'ERROR_FEEDBACK', boltIndex: clickedBoltIndex };
    }
}

// User selected Bolt 1 (Saffron).
// Test Move: Clicking Bolt 0 -> MOVE
assert.strictEqual(handleSelectionClick(1, 0, mockBolts).action, 'MOVE');
// Test Deselect: Clicking Bolt 1 again -> DESELECT
assert.strictEqual(handleSelectionClick(1, 1, mockBolts).action, 'DESELECT');
// Test Smart Switch: Clicking Bolt 2 (Emerald) -> SWITCH_SELECT (no annoying error!)
assert.strictEqual(handleSelectionClick(1, 2, mockBolts).action, 'SWITCH_SELECT');
// Test Error Feedback: Clicking Bolt 4 (Completed) -> ERROR_FEEDBACK (wobble shake)
assert.strictEqual(handleSelectionClick(1, 4, mockBolts).action, 'ERROR_FEEDBACK');

console.log('✅ Smart switch selection & visceral error feedback verified 100%!');
