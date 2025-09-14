/**
 * Jest 测试环境设置
 */

// 模拟 Chrome 扩展 API
global.chrome = {
  runtime: {
    sendMessage: jest.fn(),
    onMessage: {
      addListener: jest.fn()
    },
    onInstalled: {
      addListener: jest.fn()
    }
  },
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn()
    }
  },
  tabs: {
    create: jest.fn(),
    query: jest.fn(),
    sendMessage: jest.fn()
  },
  scripting: {
    executeScript: jest.fn()
  }
};

// 模拟 DOM API
Object.defineProperty(window, 'location', {
  value: {
    pathname: '/i/bookmarks',
    href: 'https://x.com/i/bookmarks'
  },
  writable: true
});

// 模拟 fetch
global.fetch = jest.fn();

// 模拟 MutationObserver
global.MutationObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  disconnect: jest.fn()
}));

// 模拟 console 方法（可选，用于测试时减少输出）
// global.console = {
//   ...console,
//   log: jest.fn(),
//   error: jest.fn(),
//   warn: jest.fn()
// };
