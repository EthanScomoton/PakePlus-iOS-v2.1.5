'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync, execFileSync } = require('node:child_process')
const sharp = require('sharp')

const project = path.join(__dirname, '..')
const icons = 'PakePlus/Assets.xcassets/AppIcon.appiconset/'
const plist = 'PakePlus/Info.plist'
const pbx = 'PakePlus.xcodeproj/project.pbxproj'
const html = 'PakePlus/pp-web/index.html'

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iOS 配置测试-'))
    t.after(() => fs.rmSync(root, {recursive:true,force:true}))
    const file = name => path.join(root, name)
    const put = (name, contents) => {
        fs.mkdirSync(path.dirname(file(name)), {recursive:true})
        fs.writeFileSync(file(name), contents)
    }
    const read = name => fs.readFileSync(file(name),'utf8')
    const info = () => JSON.parse(execFileSync('/usr/bin/plutil',['-convert','json','-o','-','--',file(plist)]))
    for (const f of [plist,pbx,icons+'Contents.json','scripts/ppworker.cjs','scripts/worker-utils.cjs','app-icon.png']) {
        put(f, fs.readFileSync(path.join(project,f)))
    }
    put('PakePlus/vConsole.js','original console')
    put('PakePlus/custom.js','original js')
    put('PakePlus/index.html','original demo')
    put('scripts/www/index.html','<title>Demo</title>')
    put('scripts/www/assets/子 页面.html','ok')
    put('job.env','EXISTING=private-fixture\n')
    const settings = JSON.parse(fs.readFileSync(path.join(project,'scripts/ppconfig.json')))
    const run = (override={}, success=true, args=[], env=file('job.env')) => {
        const cfg={...settings,ios:{...settings.ios,...override}}
        put('scripts/ppconfig.json',JSON.stringify(cfg))
        const result=spawnSync(process.execPath,[file('scripts/ppworker.cjs'),...args],{
            cwd:os.tmpdir(),encoding:'utf8',timeout:30000,
            env:{...process.env,NODE_PATH:path.join(project,'node_modules'),GITHUB_ENV:env}
        })
        assert.ifError(result.error)
        assert.equal(result.status,success?0:1,result.stdout+result.stderr)
        assert.doesNotMatch(result.stdout+result.stderr,/private-fixture/)
        return result
    }
    return {file,put,read,run,info,settings}
}

test('both build settings and Info.plist match the config, repeated runs are stable',t=>{
    const {read,info,run,settings}=fixture(t)
    const {id,version,isHtml,showName,webUrl}=settings.ios
    run()
    const plist=info()
    assert.equal(plist.PP_START,isHtml?'bundle':'network')
    assert.equal(plist.CFBundleDisplayName,showName)
    assert.equal(plist.WEBURL??plist.BASE_URL,isHtml?'':webUrl)
    assert.equal(read(pbx).split('PRODUCT_BUNDLE_IDENTIFIER = '+id+';').length,3)
    assert.equal(read(pbx).split('MARKETING_VERSION = '+version+';').length,3)
    assert.match(run().stdout,/0 files changed/)
})

test('icon-only creates opaque PNGs of the exact catalog sizes, without touching the app config',async t=>{
    const {read,file,run}=fixture(t)
    const old=[read(plist),read(pbx),read('job.env')]
    run({id:'ignored here'},true,['--icon-only'])
    assert.deepEqual([read(plist),read(pbx),read('job.env')],old)
    const images=JSON.parse(read(icons+'Contents.json')).images
    assert.equal(images.length,16)
    for (const entry of images) {
        const px=Number(entry.size.split('x')[0])*Number((entry.scale ?? '1x')[0])
        const m=await sharp(file(icons+entry.filename)).metadata()
        assert.deepEqual([m.width,m.height,m.format,m.hasAlpha],[px,px,'png',false])
    }
})

test('offline to remote and back preserves the original files and escapes display text',t=>{
    const {run,read,info,file,settings}=fixture(t)
    const name='应用 "A&B" <demo> $1'
    settings.phone.webview.userAgent='PakePlus iOS 3.2'
    run({isHtml:true,showName:name,safeArea:'fullscreen',debug:true,pubBody:'one\r\nKEY=embedded\nthree'})
    assert.equal(info().CFBundleDisplayName,name)
    assert.equal(info().DEBUG,true)
    assert.equal(info().FULLSCREEN,true)
    assert.equal(info().USERAGENT,settings.phone.webview.userAgent)
    assert.equal(read(html),read('scripts/www/index.html'))
    assert.equal(read('PakePlus/pp-web/assets/子 页面.html'),'ok')
    assert.match(read('job.env'),/PUBBODY<<(PP_[^\n]+)\none\nKEY=embedded\nthree\n\1\n/)
    run({isHtml:false,webUrl:'http://example.org/',safeArea:'left',debug:false})
    assert.equal(info().PP_START,'network')
    assert.equal(info().SAFEAREA,'left')
    assert.equal(info().FULLSCREEN,false)
    assert.equal(info().DEBUG,false)
    assert.equal(info().NSAppTransportSecurity.NSAllowsArbitraryLoadsInWebContent,true)
    assert.equal(fs.existsSync(file(html)),false)
    run({isHtml:false,webUrl:'https://example.org/?a=1&b=2'})
    assert.equal(info().NSAppTransportSecurity.NSAllowsArbitraryLoadsInWebContent,false)
    run({isHtml:true})
    assert.equal(read(html),read('scripts/www/index.html'))
    assert.equal(read('PakePlus/index.html'),'original demo')
    assert.equal(read('PakePlus/vConsole.js'),'original console')
    assert.equal(read('PakePlus/custom.js'),'original js')
})

test('settings, paths, malformed project and empty index fail before installation',t=>{
    const {run,read,put,file}=fixture(t)
    const baseline=[read(plist),read(pbx),read('job.env')]
    for (const invalid of [{version:'1.2-beta'},{id:'invalid;id'},{name:'bad\nname'},{icon:'../app.png'},
        {icon:'C:/app.png'},{safeArea:'bad'},{webUrl:'file:///tmp/private'},{debug:'false'},
        {showName:'$(PRODUCT_NAME)'},{webUrl:'javascript:void(0)'},{webUrl:'https://user@example.org/'}]) {
        run({isHtml:false,...invalid},false)
        assert.deepEqual([read(plist),read(pbx),read('job.env')],baseline)
    }
    run({},false,['--unexpected'])
    fs.unlinkSync(file('scripts/www/index.html'))
    run({isHtml:true},false)
    assert.deepEqual([read(plist),read(pbx),read('job.env')],baseline)
    put(pbx,read(pbx).replace('MARKETING_VERSION','OTHER'))
    run({isHtml:false},false)
    assert.equal(read(plist),baseline[0])
})

test('modified generated files and symlinks are preserved and rejected',t=>{
    const {file,run,read,put}=fixture(t)
    fs.symlinkSync(file('app-icon.png'),file('linked.png'))
    run({icon:'linked.png'},false)
    run({isHtml:true})
    put(html,'manual edit')
    run({isHtml:false},false)
    assert.equal(read(html),'manual edit')
})

test('late error rolls back project, plist, web assets and icons',t=>{
    const {file,read,run}=fixture(t)
    const baseline=[read(plist),read(pbx)]
    run({isHtml:true,showName:'New app'},false,[],file('scripts'))
    assert.deepEqual([read(plist),read(pbx)],baseline)
    assert.equal(fs.existsSync(file(html)),false)
    assert.deepEqual(fs.readdirSync(file(icons)),['Contents.json'])
})
