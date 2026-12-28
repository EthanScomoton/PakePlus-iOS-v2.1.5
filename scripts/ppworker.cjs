'use strict'
const fs = require('node:fs')
const { spawnSync } = require('node:child_process')
const sharp = require('sharp')
const { config, install, local, read, webBundle } = require('./worker-utils.cjs')

const projectFile = 'PakePlus.xcodeproj/project.pbxproj'
const plist = 'PakePlus/Info.plist'
const icons = 'PakePlus/Assets.xcassets/AppIcon.appiconset/'

function convert(format, input) {
    const result = spawnSync('/usr/bin/plutil', ['-convert', format, '-o', '-', '--', '-'], {
        input, timeout: 15000, maxBuffer: 4 * 1024 * 1024,
    })
    if (result.error || result.status !== 0) throw new Error('Cannot convert Info.plist using macOS plutil')
    return result.stdout
}

function setting(text, key, value) {
    const pattern = new RegExp('^([ \\t]*' + key + '\\s*=\\s*)[^;\\n]+;', 'gm')
    let count = 0
    const next = text.replace(pattern, (_, prefix) => {
        count++
        return prefix + value + ';'
    })
    if (count !== 2) throw new Error('Expected Debug and Release settings for ' + key)
    return next
}

function configure(files, cfg) {
    if (!/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(cfg.id)) throw new Error('Invalid bundle identifier')
    if (!/^[0-9]+(?:\.[0-9]+){0,2}$/.test(cfg.version)) throw new Error('Invalid iOS version')
    if ([cfg.showName, cfg.webUrl, cfg.userAgent].some(value => /\$[({]/.test(value))) {
        throw new Error('Xcode variable substitution is not supported in app settings')
    }
    const project = setting(read(projectFile), 'PRODUCT_BUNDLE_IDENTIFIER', cfg.id)
    files.set(projectFile, setting(project, 'MARKETING_VERSION', cfg.version))

    const info = JSON.parse(convert('json', fs.readFileSync(local(plist))))
    const urlKey = Object.hasOwn(info, 'BASE_URL') ? 'BASE_URL' : 'WEBURL'
    if (!Object.hasOwn(info, urlKey)) throw new Error('Missing app URL key in Info.plist')
    Object.assign(info, {
        CFBundleDisplayName: cfg.showName,
        [urlKey]: cfg.webUrl,
        PP_START: cfg.isHtml ? 'bundle' : 'network',
        USERAGENT: cfg.userAgent,
        DEBUG: cfg.debug,
        FULLSCREEN: cfg.safeArea === 'fullscreen',
        SAFEAREA: cfg.safeArea,
    })
    const transport = info.NSAppTransportSecurity ?? {}
    delete transport.NSAllowsArbitraryLoads
    transport.NSAllowsArbitraryLoadsInWebContent = cfg.webUrl.startsWith('http://')
    info.NSAppTransportSecurity = transport
    files.set(plist, convert('xml1', JSON.stringify(info)))
    webBundle(files, 'PakePlus/pp-web', cfg.isHtml)
}

async function prepareIcons(files, imagePath) {
    const input = fs.readFileSync(local(imagePath))
    if (!['png', 'jpeg', 'webp'].includes((await sharp(input).metadata()).format)) {
        throw new Error('Expected a PNG, JPEG or WebP icon')
    }
    const { images } = JSON.parse(read(icons + 'Contents.json'))
    if (!Array.isArray(images) || !images.length) throw new Error('Missing AppIcon entries')
    let marketing = false
    for (const { filename, scale, size } of images) {
        const factor = scale ?? (size === '1024x1024' ? '1x' : '')
        if (!/^[A-Za-z0-9._@-]+\.png$/.test(filename) || !/^[1-3]x$/.test(factor) ||
            !/^\d+(?:\.\d+)?x\d+(?:\.\d+)?$/.test(size)) throw new Error('Invalid AppIcon entry')
        const [w, h] = size.split('x').map(Number)
        const pixels = w * Number(factor[0])
        if (w !== h || !Number.isInteger(pixels) || pixels < 1 || pixels > 1024 || files.has(icons + filename)) {
            throw new Error('Invalid or duplicate AppIcon size or filename')
        }
        marketing ||= pixels === 1024
        const result = await sharp(input).rotate().resize(pixels, pixels, {fit:'contain', background:'#ffffff'})
            .flatten({background:'#ffffff'}).removeAlpha().png().toBuffer()
        files.set(icons + filename, result)
    }
    if (!marketing) throw new Error('Missing 1024 px AppIcon')
}

async function main() {
    const args = process.argv.slice(2)
    if (args.length > 1 || (args.length && args[0] !== '--icon-only')) throw new Error('Usage: ppworker.cjs [--icon-only]')
    const files = new Map()
    const cfg = args.length ? null : config('ios')
    if (cfg) configure(files, cfg)
    const settings = cfg ?? JSON.parse(read('scripts/ppconfig.json')).ios
    await prepareIcons(files, settings.icon ?? 'app-icon.png')
    console.log('iOS preparation complete (' + install(files, cfg) + ' files changed)')
}

main().catch(error => {
    console.error('iOS preparation failed:', error.message)
    process.exitCode = 1
})
