'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

// Resolve everything from this checkout, including when invoked from a parent directory.
const root = path.resolve(__dirname, '..')
function local(relative) {
    if (typeof relative !== 'string' || !relative || path.isAbsolute(relative) ||
        relative.includes('\\') || /[:\x00-\x1f]/.test(relative) ||
        relative.split('/').some(p => p.startsWith('.') && p !== '.')) {
        throw new Error('Expected a relative project path')
    }
    const destination = path.resolve(root, relative)
    const parts = path.relative(root, destination).split(path.sep)
    if (!parts[0] || parts[0] === '..') throw new Error('Invalid project path')
    let current = root
    for (const part of parts) {
        current = path.join(current, part)
        if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
            throw new Error('Symbolic links are not supported in package inputs or outputs')
        }
    }
    return destination
}

function read(relative) {
    return fs.readFileSync(local(relative), 'utf8')
}

function line(value, label, optional = false) {
    if (typeof value !== 'string' || (!optional && !value.trim()) ||
        /[\x00-\x1f\x7f\u2028\u2029]/.test(value)) throw new Error('Invalid ' + label)
    return value
}

function config(platform) {
    const all = JSON.parse(read('scripts/ppconfig.json'))
    const cfg = all[platform]
    if (!cfg) throw new Error('Missing ' + platform + ' configuration')
    const name = line(cfg.name, 'name')
    const showName = line(cfg.showName || name, 'showName')
    const id = line(cfg.id, 'id')
    const version = line(cfg.version, 'version')
    const userAgent = line(all.phone?.webview?.userAgent ?? '', 'userAgent', true)
    if (!/^[0-9]+(?:\.[0-9]+){0,2}(?:[-+][A-Za-z0-9.-]+)?$/.test(version)) {
        throw new Error('Invalid version')
    }
    if (/[\\/]/.test(name) || ['.', '..'].includes(name)) throw new Error('Invalid package name')
    const safeArea = cfg.safeArea ?? 'all'
    if (!['all','top','bottom','left','right','vertical','horizontal','none','fullscreen'].includes(safeArea)) {
        throw new Error('Invalid safeArea')
    }
    const { isHtml = false, debug = false, pubBody = '' } = cfg
    if (typeof isHtml !== 'boolean' || typeof debug !== 'boolean') throw new Error('Expected boolean settings')
    if (typeof pubBody !== 'string' || pubBody.includes('\0')) throw new Error('Invalid pubBody')
    let webUrl = ''
    if (!isHtml) {
        const raw = line(cfg.webUrl, 'webUrl')
        if (!/^https?:\/\//i.test(raw) || /[\\\s]/.test(raw)) throw new Error('Invalid webUrl')
        const url = new URL(raw)
        if (!url.hostname || url.username || url.password) throw new Error('Expected an HTTP(S) URL without credentials')
        webUrl = url.href
    }
    return { ...cfg, name, showName, version, id, userAgent, safeArea, isHtml, debug, pubBody, webUrl }
}

function replaceOne(text, expression, change) {
    let count = 0
    const next = text.replace(expression, (...match) => {
        count++
        return change(...match)
    })
    if (count !== 1) throw new Error('Expected exactly one setting for ' + expression.source)
    return next
}

function emitEnvironment(cfg) {
    const env = process.env.GITHUB_ENV
    if (!env) return
    const info = fs.lstatSync(env, { throwIfNoEntry: false })
    if (info && !info.isFile()) throw new Error('GITHUB_ENV must be a regular file')
    let text = ''
    for (const [key, value] of Object.entries({
        NAME: cfg.name, VERSION: cfg.version, PUBBODY: cfg.pubBody, ISHTML: cfg.isHtml
    })) {
        const normalized = String(value).replace(/\r\n?/g, '\n')
        if (!normalized.includes('\n')) {
            text += key + '=' + normalized + '\n'
            continue
        }
        let delimiter
        do { delimiter = 'PP_' + randomUUID() } while (normalized.includes(delimiter))
        text += key + '<<' + delimiter + '\n' + normalized + '\n' + delimiter + '\n'
    }
    fs.appendFileSync(env, text, { encoding: 'utf8', mode: 0o600 })
}

// Prepare all outputs first. Roll back only files belonging to this invocation.
function install(files, cfg) {
    const temp = fs.mkdtempSync(path.join(root, '.pake-worker-'))
    const journal = []
    try {
        const staged = []
        for (const [relative, contents] of files) {
            const dest = local(relative)
            const stat = fs.lstatSync(dest, { throwIfNoEntry: false })
            if (stat && !stat.isFile()) throw new Error('Expected a regular file at ' + relative)
            const previous = stat ? fs.readFileSync(dest) : null
            if (contents === null ? !stat : previous?.equals(Buffer.from(contents))) continue
            const next = path.join(temp, 'next-' + staged.length)
            if (contents !== null) fs.writeFileSync(next, contents, { mode: stat?.mode ?? 0o644 })
            staged.push({ dest, next, previous, remove: contents === null })
        }
        for (const entry of staged) {
            fs.mkdirSync(path.dirname(entry.dest), { recursive: true })
            if (entry.remove) fs.unlinkSync(entry.dest)
            else fs.renameSync(entry.next, entry.dest)
            journal.push(entry)
        }
        if (cfg) emitEnvironment(cfg)
        return journal.length
    } catch (error) {
        for (const { dest, previous } of journal.reverse()) {
            if (previous === null) fs.rmSync(dest, { force: true })
            else fs.writeFileSync(dest, previous)
        }
        throw error
    } finally {
        fs.rmSync(temp, { recursive: true, force: true })
    }
}

module.exports = { local, read, config, replaceOne, install }

// Only replace an existing web tree that exactly matches the previous generated content.
// A fresh checkout with the generated files is also valid because the manifest travels with it.
function webBundle(files, destination, enabled) {
    const { createHash } = require('node:crypto')
    const digest = data => createHash('sha256').update(data).digest('hex')
    const manifest = destination + '.files.json'
    function collect(base, prefix = '') {
        const entries = []
        for (const entry of fs.readdirSync(local(base + '/' + prefix), { withFileTypes: true })) {
            const name = prefix + entry.name
            if (entry.name.startsWith('.') || /\.(?:pem|key|p12|keystore|jks)$/i.test(entry.name)) {
                if (entry.name === '.DS_Store' && base === 'scripts/www') continue
                throw new Error('Remove hidden or private files from the web bundle')
            }
            const file = local(base + '/' + name)
            if (entry.isDirectory()) entries.push(...collect(base, name + '/'))
            else if (entry.isFile()) entries.push([name, fs.readFileSync(file)])
            else throw new Error('Unsupported web file')
        }
        return entries
    }
    const current = fs.existsSync(local(destination)) ? collect(destination) : []
    const previous = fs.existsSync(local(manifest)) ? JSON.parse(read(manifest)) : {}
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) ||
        current.length !== Object.keys(previous).length ||
        current.some(([name, data]) => previous[name] !== digest(data))) {
        throw new Error('Generated web bundle was modified. Preserve local changes before regenerating')
    }
    const source = enabled ? collect('scripts/www') : []
    const unique = new Set(source.map(([name]) => name.normalize('NFC').toLowerCase()))
    if (source.length !== unique.size) throw new Error('Conflicting web file names')
    if (enabled && !source.some(([name, data]) => name === 'index.html' && data.toString().trim())) {
        throw new Error('Missing scripts/www/index.html')
    }
    for (const [name] of current) files.set(destination + '/' + name, null)
    for (const [name, data] of source) files.set(destination + '/' + name, data)
    const hashes = Object.fromEntries(source.map(([name, data]) => [name, digest(data)]))
    files.set(manifest, enabled ? JSON.stringify(hashes, null, 2) + '\n' : null)
}
module.exports.webBundle = webBundle
