// Builds the files of a release into build/ and the site into build/site.
//   node tools/build.mjs site       the page for GitHub Pages
//   node tools/build.mjs small      archive for a computer with Node.js
//   node tools/build.mjs linux      needs dpkg-deb, rpmbuild, mksquashfs, zstd
//   node tools/build.mjs windows    needs makensis; works on Linux too
//   node tools/build.mjs macos      needs a Mac: codesign, hdiutil, ditto
import {chmod, cp, mkdir, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {BASE, BUILD, REPOSITORY, ROOT, VERSION, copyApp, empty, run} from './common.mjs';
import {appImageRuntime, nodeRuntime} from './runtime.mjs';

const PACKAGING = path.join(ROOT, 'tools/packaging');
const SUMMARY = 'Finds links that work on your computer and break on GitHub Pages';
const AUTHOR = 'Denis Gutsuliak <63502910+d9911@users.noreply.github.com>';
const work = name => empty(path.join(BUILD, 'work', name));
const output = name => path.join(BUILD, name);
const put = async (file, text, mode) => { await mkdir(path.dirname(file), {recursive: true}); await writeFile(file, text); if (mode) await chmod(file, mode); };
const copy = async (from, to, mode) => { await mkdir(path.dirname(to), {recursive: true}); await cp(from, to); if (mode) await chmod(to, mode); };
const template = async (name, values) => (await readFile(path.join(PACKAGING, name), 'utf8')).replace(/@([A-Z]+)@/g, (all, key) => { if (!(key in values)) throw Error(`${name}: ${all}`); return values[key]; });

/** Application, Node.js and licences: the same folder in every package. */
async function program(folder, system, arch) {
  await copyApp(path.join(folder, 'app'));
  if (process.platform !== 'win32') run('chmod', ['-R', 'a-x,a+X', path.join(folder, 'app')]);
  const node = await nodeRuntime(system, arch);
  await copy(node.program, path.join(folder, 'runtime', system === 'win' ? 'node.exe' : 'node'), 0o755);
  await copy(node.licence, path.join(folder, 'runtime/LICENSE-nodejs.txt'), 0o644);
  await copy(path.join(ROOT, 'LICENSE'), path.join(folder, 'LICENSE.txt'), 0o644);
  if (system !== 'win') await copy(path.join(PACKAGING, 'link-sweep.sh'), path.join(folder, 'link-sweep'), 0o755);
}

async function site() {
  const folder = await empty(output('site'));
  await copyApp(path.join(folder, 'app'), {page: true});
  for (const name of ['index.html', 'docs/preview', 'docs/images']) await cp(path.join(ROOT, name), path.join(folder, name), {recursive: true, filter: file => !file.endsWith('desktop.ini')});
}

async function small() {
  const top = `${BASE}-node`, folder = path.join(await work('small'), top);
  await copyApp(path.join(folder, 'app'));
  await cp(path.join(ROOT, 'app/scripts'), path.join(folder, 'app/scripts'), {recursive: true});
  await cp(path.join(ROOT, 'commands'), path.join(folder, 'commands'), {recursive: true, filter: file => !/tests\.\w+$/i.test(file)});
  await copy(path.join(ROOT, 'LICENSE'), path.join(folder, 'LICENSE.txt'));
  zip(path.dirname(folder), top, output(`${BASE}-node.zip`));
}

function zip(folder, name, target) {
  run('rm', ['-f', target]);
  run('zip', ['-qr9X', target, name], {cwd: folder});
}

async function linux() {
  for (const [arch, node, debian] of [['x86_64', 'x64', 'amd64'], ['aarch64', 'arm64', 'arm64']]) {
    // the tree of a system package
    const tree = await work('linux-' + arch), home = path.join(tree, 'opt/link-sweep');
    await program(home, 'linux', node);
    await put(path.join(tree, 'usr/share/applications/link-sweep.desktop'), await template('link-sweep.desktop', {EXEC: '/opt/link-sweep/link-sweep'}));
    await copy(path.join(ROOT, 'app/src/assets/icon.svg'), path.join(tree, 'usr/share/icons/hicolor/scalable/apps/link-sweep.svg'));
    for (const size of [192, 512]) await copy(path.join(ROOT, `app/src/assets/icon-${size}.png`), path.join(tree, `usr/share/icons/hicolor/${size}x${size}/apps/link-sweep.png`));
    await mkdir(path.join(tree, 'usr/bin'), {recursive: true});
    await symlink('/opt/link-sweep/link-sweep', path.join(tree, 'usr/bin/link-sweep'));
    run('chmod', ['-R', 'u+rwX,go+rX,go-w', tree]);
    const size = Number(run('du', ['-sk', tree], {stdio: 'pipe'}).toString().split('\t')[0]);

    // archive
    const top = `${BASE}-linux-${arch}`, archive = path.join(await work('archive-' + arch), top);
    await cp(home, archive, {recursive: true});
    run('tar', ['-czf', output(top + '.tar.gz'), '--owner=0', '--group=0', '-C', path.dirname(archive), top]);

    // Ubuntu, Debian
    const deb = await work('deb-' + arch);
    run('cp', ['-a', tree + '/.', deb]);
    await put(path.join(deb, 'DEBIAN/control'), `Package: link-sweep\nVersion: ${VERSION}\nArchitecture: ${debian}\nMaintainer: ${AUTHOR}\nInstalled-Size: ${size}\nDepends: libc6 (>= 2.28), libstdc++6\nRecommends: xdg-utils\nSection: web\nPriority: optional\nHomepage: ${REPOSITORY}\nDescription: ${SUMMARY}\n It names the reason of every broken link: letter case, a site in a folder,\n a file hidden by Jekyll, a file that is not in Git.\n`);
    run('dpkg-deb', ['--root-owner-group', '-Zxz', '--build', deb, output(`link-sweep_${VERSION}_${debian}.deb`)]);

    // Fedora
    const rpm = await work('rpm-' + arch);
    await put(path.join(rpm, 'link-sweep.spec'), await template('link-sweep.spec', {VERSION, SUMMARY, REPOSITORY, TREE: tree}));
    run('rpmbuild', ['-bb', '--quiet', '--target', arch, '--define', `_topdir ${rpm}/top`, '--define', `_rpmdir ${rpm}/out`, path.join(rpm, 'link-sweep.spec')]);
    await copy(path.join(rpm, 'out', arch, `link-sweep-${VERSION}-1.${arch}.rpm`), output(top + '.rpm'));

    // Arch Linux
    const pkg = await work('arch-' + arch);
    run('cp', ['-a', tree + '/.', pkg]);
    await put(path.join(pkg, '.PKGINFO'), `pkgname = link-sweep\npkgbase = link-sweep\npkgver = ${VERSION}-1\npkgdesc = ${SUMMARY}\nurl = ${REPOSITORY}\nbuilddate = ${Math.floor(Date.now() / 1000)}\npackager = ${AUTHOR}\nsize = ${size * 1024}\narch = ${arch}\nlicense = MIT\ndepend = glibc\ndepend = gcc-libs\noptdepend = xdg-utils: open the page in the browser\n`);
    run('tar', ['--zstd', '-cf', output(top + '.pkg.tar.zst'), '--owner=0', '--group=0', '-C', pkg, '.PKGINFO', 'opt', 'usr'], {env: {...process.env, ZSTD_CLEVEL: '19'}});

    // one file for any system
    const image = await work('appimage-' + arch);
    run('cp', ['-a', home + '/.', image]);
    await symlink('link-sweep', path.join(image, 'AppRun'));
    await put(path.join(image, 'link-sweep.desktop'), await template('link-sweep.desktop', {EXEC: 'link-sweep'}));
    await copy(path.join(ROOT, 'app/src/assets/icon-512.png'), path.join(image, 'link-sweep.png'));
    await symlink('link-sweep.png', path.join(image, '.DirIcon'));
    const squash = path.join(BUILD, 'work', `appimage-${arch}.squashfs`);
    await rm(squash, {force: true});
    run('mksquashfs', [image, squash, '-root-owned', '-noappend', '-quiet', '-no-progress', '-comp', 'zstd']);
    await writeFile(output(top + '.AppImage'), Buffer.concat([await readFile(await appImageRuntime(arch)), await readFile(squash)]));
    await chmod(output(top + '.AppImage'), 0o755);
  }
}

async function windows() {
  for (const [arch, node] of [['x86_64', 'x64'], ['arm64', 'arm64']]) {
    const top = `${BASE}-windows-${arch}`, folder = path.join(await work('windows-' + arch), top);
    await program(folder, 'win', node);
    await copy(path.join(PACKAGING, 'link-sweep.cmd'), path.join(folder, 'link-sweep.cmd'));
    await copy(path.join(ROOT, 'app/src/assets/app.ico'), path.join(folder, 'link-sweep.ico'));
    const define = {VERSION, FOLDER: folder, REPOSITORY};
    const nsis = (script, target) => run('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', ...Object.entries({...define, OUTPUT: target}).map(([key, value]) => `-D${key}=${value}`), path.join(PACKAGING, script)]);
    nsis('launcher.nsi', path.join(folder, 'LinkSweep.exe'));
    zip(path.dirname(folder), top, output(top + '-portable.zip'));
    nsis('setup.nsi', output(top + '-setup.exe'));
  }
}

async function macos() {
  for (const [arch, node] of [['arm64', 'arm64'], ['x86_64', 'x64']]) {
    const folder = await work('macos-' + arch), app = path.join(folder, 'Link Sweep.app'), contents = path.join(app, 'Contents');
    await program(path.join(contents, 'Resources'), 'darwin', node);
    await put(path.join(contents, 'Info.plist'), await template('Info.plist', {VERSION}));
    await put(path.join(contents, 'MacOS/link-sweep'), '#!/bin/sh\nexec "$(dirname -- "$0")/../Resources/link-sweep" "$@"\n', 0o755);
    await copy(path.join(PACKAGING, 'app.icns'), path.join(contents, 'Resources/app.icns'));
    // Node.js keeps the signature of its authors, the application around it gets a local one
    run('codesign', ['--force', '--sign', '-', app]);
    run('codesign', ['--verify', '--strict', app]);
    run('ditto', ['-c', '-k', '--keepParent', app, output(`${BASE}-macos-${arch}.zip`)]);
    await symlink('/Applications', path.join(folder, 'Applications'));
    run('hdiutil', ['create', '-quiet', '-ov', '-volname', 'Link Sweep', '-srcfolder', folder, '-format', 'UDZO', output(`${BASE}-macos-${arch}.dmg`)]);
  }
}

const targets = {site, small, linux, windows, macos}, asked = process.argv.slice(2);
if (!asked.length || asked.some(name => !targets[name])) throw Error('build.mjs ' + Object.keys(targets).join(' | '));
await mkdir(BUILD, {recursive: true});
for (const name of asked) { await targets[name](); console.log(name, 'is ready'); }
