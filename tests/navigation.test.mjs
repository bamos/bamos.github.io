import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import '../js/home-view.js';

const {parseViewHash, getInitialView} = globalThis.homeView;

test('incoming section links can still open a view', () => {
    for (const [section, fragment] of [
        ['publications', '#publications'], ['code', '#code'],
        ['presentations', '#presentations'], [null, '#collapsed'],
    ]) {
        for (const formalBio of [false, true]) {
            const hash = fragment + (formalBio ? '+formal' : '');
            const parsed = parseViewHash(hash);
            assert.equal(parsed.section, section);
            assert.equal(parsed.formalBio, formalBio);
        }
    }
});

test('the default page opens Publications, and #formal independently enables its formal biography', () => {
    assert.equal(parseViewHash('').section, 'publications');
    assert.equal(parseViewHash('').formalBio, false);
    assert.deepEqual(parseViewHash('#formal'), {section: 'publications', formalBio: true, anchor: ''});
    assert.equal(parseViewHash('#formal+code').section, 'code');
    assert.equal(parseViewHash('#code+bio').formalBio, true);
});

test('year and publication links keep their original anchors', () => {
    for (const anchor of ['publications-2021', 'tr-amos2021modelbased']) {
        const parsed = parseViewHash('#' + anchor + '+formal');
        assert.equal(parsed.anchor, anchor);
        assert.equal(parsed.formalBio, true);
    }
});

test('older Talks links open Presentations', () => {
    for (const hash of ['#talks', '#-talks', '#talks+formal']) {
        assert.equal(parseViewHash(hash).section, 'presentations');
    }
    assert.equal(parseViewHash('#-talks').anchor, '-presentations');
});

test('refresh resets to the default section and biography', () => {
    for (const hash of ['', '#presentations+formal', '#code+bio', '#collapsed']) {
        assert.deepEqual(getInitialView(hash, 'reload'),
            {section:'publications', formalBio:false, anchor:''});
    }
    assert.equal(getInitialView('#presentations', 'navigate').section, 'presentations');
});

test('encoded and malformed fragments do not break navigation', () => {
    assert.equal(parseViewHash('#code%2Bformal').formalBio, true);
    assert.doesNotThrow(() => parseViewHash('#%broken'));
});

test('the initial view is applied before the interactive module or page content loads', () => {
    const bootstrap = readFileSync(new URL('../js/home-view.js', import.meta.url), 'utf8');
    for (const [hash, section, formal] of [
        ['#presentations', 'presentations', 'false'], ['#talks+formal', 'presentations', 'true'],
        ['#code+bio', 'code', 'true'], ['#collapsed+formal', 'collapsed', 'true'],
        ['#-talks+formal', 'presentations', 'true'], ['', 'publications', 'false'],
    ]) {
        const dataset = {};
        vm.runInNewContext(bootstrap, {
            document: {documentElement: {dataset}}, location: {hash},
            setTimeout() {}, clearTimeout() {},
        });
        assert.equal(dataset.homeSection, section);
        assert.equal(dataset.homeFormal, formal);
    }
});

test('incoming anchors stay hidden until positioned, with a fallback if navigation code fails', () => {
    const bootstrap = readFileSync(new URL('../js/home-view.js', import.meta.url), 'utf8');
    for (const navigationType of ['navigate', 'reload', 'back_forward']) {
        const dataset = {};
        let fallback;
        const context = {
            document: {documentElement: {dataset}}, location: {hash: '#presentations'},
            performance: {getEntriesByType: () => [{type: navigationType}]},
            setTimeout(callback) { fallback = callback; }, clearTimeout() {},
        };
        vm.runInNewContext(bootstrap, context);
        assert.equal('homePending' in dataset, navigationType === 'navigate');
        if (fallback) {
            fallback();
            assert.equal('homePending' in dataset, false);
        }
    }
});
