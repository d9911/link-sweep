import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {offerToOpen, openBrowser} from './src/open-browser.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const meta=JSON.parse(await readFile(path.join(root,'app.json'),'utf8'));
const files=new Map(Object.entries({'/':'index.html','/index.html':'index.html','/src/js/app.mjs':'src/js/app.mjs','/src/js/tool.mjs':'src/js/tool.mjs','/src/js/lib.mjs':'src/js/lib.mjs','/src/css/style.css':'src/css/style.css','/src/js/boot.js':'src/js/boot.js','/app.json':'app.json','/src/assets/icon.svg':'src/assets/icon.svg'}));
for(const file of ['src/js/scan.mjs','src/js/check.mjs','src/js/reasons.mjs','src/js/report-view.mjs','src/js/preferences.mjs','src/js/ui-copy.mjs','src/js/i18n.mjs','src/js/messages.mjs','src/js/drafts.mjs','src/js/pwa.mjs','sw.js','manifest.webmanifest','src/assets/icon-192.png','src/assets/icon-512.png','src/assets/icon-maskable-512.png','src/assets/apple-touch-icon.png','src/assets/fonts/geologica-latin.woff2','src/assets/fonts/geologica-cyrillic.woff2'])files.set('/'+file,file);
for(const file of meta.vendor??[])files.set('/vendor/'+file,'vendor/'+file);
export function createServer(){return http.createServer(async(req,res)=>{
 const port=req.socket.localPort;res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){res.writeHead(403);return res.end();}
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 let route;try{route=new URL(req.url,'http://localhost').pathname;}catch{res.writeHead(400);return res.end();}
 if(route==='/health'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({id:meta.id,version:meta.version}));}
 const file=files.get(route);if(!file){res.writeHead(404);return res.end();}
 try{const data=await readFile(path.join(root,file));const ext=path.extname(file);res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[ext]??'application/octet-stream','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-src blob:; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});res.end(data);}catch{res.writeHead(500);res.end('Local asset unavailable');}
 });}

/** Is it this application, already started, that holds the port? */
async function alreadyRunning(url) {
  try { return (await (await fetch(url + '/health', {signal: AbortSignal.timeout(2000)})).json()).id === meta.id; } catch { return false; }
}

const listen = (server, port) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve(); });
});

/**
 * Starts the server. With `open` a second start only shows the page of the first one.
 * With `idle` (minutes, used by the installed application) the server takes the next free port when another
 * program holds its own, and stops when nobody has asked for a page for that long.
 */
export async function start({port = meta.port, open = false, idle = 0, show = openBrowser, log = console.log} = {}) {
  for (let next = port, last = port + (idle ? 9 : 0); ; next++) {
    const server = createServer(), url = `http://127.0.0.1:${next}`;
    try { await listen(server, next); }
    catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      if (open && await alreadyRunning(url)) { log(`${meta.title} is already running: ${url}`); await show(url); return null; }
      if (next < last) continue;
      throw Error('Port already in use; existing process preserved.');
    }
    if (idle) {
      const timer = setTimeout(() => { server.close(); server.closeAllConnections(); }, idle * 60000);
      server.on('request', () => timer.refresh());
      server.on('close', () => clearTimeout(timer));
    }
    log(`${meta.title}: ${url}`);
    if (open) await show(url);
    return {server, url};
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {open: {type: 'boolean'}, idle: {type: 'string', default: '0'}}});
  const port = Number(process.env.PORT ?? meta.port), idle = Number(values.idle);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port');
  if (!(idle >= 0)) throw Error('Invalid --idle');
  start({port, idle, open: values.open}).then(started => {
    if (!started) return;
    console.log(offerToOpen(started.url) ? 'Press O to open it in your default browser, Ctrl+C to stop.' : 'Ctrl+C to stop.');
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { started.server.close(); started.server.closeIdleConnections(); });
    started.server.once('close', () => process.stdin.pause());
  }, error => { console.error(error.message); process.exitCode = 1; });
}
