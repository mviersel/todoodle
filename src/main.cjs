const { app, BrowserWindow, ipcMain, Menu, nativeTheme } = require('electron');
const { readFileSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

let pendingWrite = Promise.resolve();
let activeWrites = 0;
const appearances = ['system', 'light', 'dark'];
const sortModes = ['az', 'za', 'manual'];

function dataFile(name) {
  return path.join(app.getPath('userData'), name);
}

function writeData(name, contents) {
  const file = dataFile(name);
  activeWrites += 1;
  const write = pendingWrite.then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, contents, 'utf8');
    await fs.rename(`${file}.tmp`, file);
  }).finally(() => {
    activeWrites -= 1;
  });
  pendingWrite = write.catch(() => {});
  return write;
}

function windowBackground() {
  return nativeTheme.shouldUseDarkColors ? '#17191e' : '#f5f6f7';
}

function createWindow() {
  const window = new BrowserWindow({
    width: 940,
    height: 760,
    minWidth: 480,
    minHeight: 450,
    backgroundColor: windowBackground(),
    ...(process.platform === 'darwin' && { titleBarStyle: 'hiddenInset' }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.loadFile(path.join(__dirname, 'index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) {
      createWindow();
      return;
    }
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  ipcMain.handle('tasks:load', async () => {
    await pendingWrite;
    try {
      const data = JSON.parse(await fs.readFile(dataFile('tasks.json'), 'utf8'));
      if (!Array.isArray(data)) throw new Error('Expected a task list');
      return data;
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  });

  ipcMain.handle('tasks:save', (_event, tasks) => writeData('tasks.json', JSON.stringify(tasks, null, 2)));
  ipcMain.handle('spelling:get', ({ sender }) => ({
    available: sender.session.availableSpellCheckerLanguages,
    selected: sender.session.getSpellCheckerLanguages(),
  }));
  ipcMain.handle('spelling:set', ({ sender }, languages) => {
    const available = sender.session.availableSpellCheckerLanguages;
    if (!Array.isArray(languages) || !languages.length || !languages.every(code => available.includes(code))) {
      throw new Error('Invalid spell check languages');
    }
    // Electron stores these preferences in the persistent window session.
    sender.session.setSpellCheckerLanguages([...new Set(languages)]);
  });
  ipcMain.handle('sort:get', async () => {
    await pendingWrite;
    try {
      const saved = (await fs.readFile(dataFile('sort.txt'), 'utf8')).trim();
      return sortModes.includes(saved) ? saved : 'az';
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not read the sort preference:', error.message);
      return 'az';
    }
  });
  ipcMain.handle('sort:set', (_event, mode) => {
    if (!sortModes.includes(mode)) throw new Error('Unknown sort mode');
    return writeData('sort.txt', mode);
  });
  ipcMain.handle('appearance:get', () => nativeTheme.themeSource);
  ipcMain.handle('appearance:set', (_event, appearance) => {
    if (!appearances.includes(appearance)) throw new Error('Unknown appearance');
    nativeTheme.themeSource = appearance;
    return writeData('appearance.txt', appearance);
  });

  app.whenReady().then(() => {
    if (process.platform === 'linux') Menu.setApplicationMenu(null);

    try {
      const savedAppearance = readFileSync(dataFile('appearance.txt'), 'utf8').trim();
      if (appearances.includes(savedAppearance)) nativeTheme.themeSource = savedAppearance;
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not read the appearance preference:', error.message);
    }

    nativeTheme.on('updated', () => {
      for (const window of BrowserWindow.getAllWindows()) window.setBackgroundColor(windowBackground());
    });
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('will-quit', (event) => {
    if (activeWrites === 0) return;
    event.preventDefault();
    pendingWrite.then(() => app.quit());
  });
}
