const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, imports = {}) {
  const code = ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8'),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }
  ).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (name) => (name in imports ? imports[name] : require(name)),
    module,
    module.exports
  );
  return module.exports;
}
const analytics = load('analytics.ts');

test('the client loads its own GA property directly with a single initial configuration', () => {
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const { GoogleAnalytics } = load('components/google-analytics.tsx', {
      '@/analytics': analytics,
      'next/script': {
        default: ({ children, ...props }) =>
          React.createElement('script', props, children),
      },
    });
    const html = renderToStaticMarkup(React.createElement(GoogleAnalytics));
    assert.match(
      html,
      /https:\/\/www.googletagmanager.com\/gtag\/js\?id=G-7WT72D7TKW/
    );
    assert.doesNotMatch(html, /ping\.letterpad|GTM-557WRD5R|G-D8L4KM499F/);
    const context = { dataLayer: [] };
    context.window = context;
    vm.runInNewContext(analytics.analyticsBootstrap, context);
    const commands = context.dataLayer.map((command) => Array.from(command));
    assert.equal(
      commands.filter((command) => command[0] === 'config').length,
      1
    );
    assert.equal(commands[1][1], 'G-7WT72D7TKW');
    process.env.NODE_ENV = 'development';
    assert.equal(GoogleAnalytics(), null);
  } finally {
    process.env.NODE_ENV = env;
  }
});

test('custom events queue before the Google script loads and target the Client property', () => {
  const env = process.env.NODE_ENV;
  const previousWindow = global.window;
  process.env.NODE_ENV = 'production';
  global.window = {};
  try {
    const { track } = load('track.ts', {
      './analytics': analytics,
      'ui/dist/isomorphic.mjs': {},
    });
    track({
      eventAction: 'click',
      eventCategory: 'subscribe',
      eventLabel: 'article',
    });
    const [command] = window.dataLayer;
    assert.deepEqual(Array.from(command), [
      'event',
      'GAEvent',
      {
        eventAction: 'click',
        eventCategory: 'subscribe',
        eventLabel: 'article',
        send_to: 'G-7WT72D7TKW',
      },
    ]);
    process.env.NODE_ENV = 'development';
    analytics.sendAnalyticsEvent('read');
    assert.equal(window.dataLayer.length, 1);
  } finally {
    process.env.NODE_ENV = env;
    global.window = previousWindow;
  }
});

test('article reads require 25 seconds and half-page scrolling, fire once, and clean up on navigation', () => {
  const previousWindow = global.window;
  const previousDocument = global.document;
  const events = [];
  const effects = [];
  const timers = new Map();
  const listeners = new Map();
  global.document = {
    body: { scrollHeight: 2000 },
    documentElement: { scrollHeight: 2000 },
  };
  global.window = {
    scrollY: 0,
    innerHeight: 400,
    setTimeout: (callback, delay) => {
      assert.equal(delay, 25000);
      timers.set(1, callback);
      return 1;
    },
    clearTimeout: (id) => timers.delete(id),
    addEventListener: (event, callback) => listeners.set(event, callback),
    removeEventListener: (event, callback) => {
      if (listeners.get(event) === callback) listeners.delete(event);
    },
  };
  try {
    const { ArticleEngagement } = load('features/post/article-engagement.tsx', {
      react: { useEffect: (callback) => effects.push(callback) },
      '@/analytics': { sendAnalyticsEvent: (...args) => events.push(args) },
    });
    ArticleEngagement({ postId: 'one' });
    const cleanup = effects[0]();
    window.scrollY = 500;
    listeners.get('scroll')();
    timers.get(1)();
    assert.equal(events.filter(([event]) => event === 'read').length, 0);
    window.scrollY = 600;
    listeners.get('scroll')();
    listeners.get('scroll')();
    assert.equal(events.filter(([event]) => event === 'read').length, 1);
    assert.equal(events.filter(([event]) => event === 'scroll_50').length, 1);
    cleanup();
    assert.equal(timers.size, 0);
    assert.equal(listeners.size, 0);
    ArticleEngagement({ postId: 'two' });
    const cleanupNext = effects[1]();
    listeners.get('scroll')();
    timers.get(1)();
    assert.equal(events.filter(([event]) => event === 'read').length, 2);
    cleanupNext();
  } finally {
    global.window = previousWindow;
    global.document = previousDocument;
  }
});
