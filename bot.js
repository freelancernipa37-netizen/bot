const mineflayer = require('mineflayer')
const fs = require('fs')

const config = JSON.parse(fs.readFileSync('./config.json'))

/* =====================================================
   RESET LOG FILE ON START
===================================================== */

const LOG_FILE = './logs.txt'
fs.writeFileSync(LOG_FILE, '') // ⭐ clears file every restart

function writeFileLog(text) {
  fs.appendFileSync(LOG_FILE, text + '\n')
}

/* =====================================================
   HACKER COLORS (no packages)
===================================================== */

const C = {
  reset: "\x1b[0m",
  gray: "\x1b[90m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
  red: "\x1b[31m"
}

/* =====================================================
   LOGGER
===================================================== */

function log(msg, type = 'info') {
  const time = `[${new Date().toLocaleTimeString()}]`

  const styles = {
    info:   [C.gray,   '[•]'],
    ok:     [C.green,  '[+]'],
    wait:   [C.yellow, '[~]'],
    cmd:    [C.cyan,   '[CMD]'],
    afk:    [C.magenta,'[AFK]'],
    staff:  [C.red,    '[ALERT]'],
    leave:  [C.red,    '[EXIT]'],
    chat:   [C.gray,   '[CHAT]'],
    server: [C.cyan,   '[SRV]']
  }

  const [color, tag] = styles[type] || [C.gray, '[•]']

  console.log(`${C.gray}${time}${C.reset} ${color}${tag} ${msg}${C.reset}`)
  writeFileLog(`${time} ${msg}`)
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

/* =====================================================
   UTILS
===================================================== */

function hasStaffWord(text) {
  if (!text) return false
  text = text.toLowerCase()
  return config.staffWords.some(w => text.includes(w))
}

/* =====================================================
   BOT
===================================================== */

function createBot() {

  log('Connecting...', 'wait')

  const bot = mineflayer.createBot({
    host: config.host,
    port: config.port,
    username: config.username,
    auth: config.auth
  })

  let left = false
  let ready = false        // ⭐ important fix
  const detectedStaff = new Set()

  /* ================= SAFE LEAVE ================= */

  function safeLeave(reason) {
    if (left) return
    left = true
    log(`Leaving → ${reason}`, 'leave')
    try { bot.quit() } catch {}
  }

  /* ================= STAFF ================= */

  function getRank(player) {
    const display = player.displayName?.toString()
    if (display) {
      const m = display.match(/\[(.*?)\]/)
      if (m) return m[1]
    }
    return 'STAFF'
  }

  function isStaff(player) {
    if (!config.enableStaffCheck) return false
    return player.gamemode === 3 || hasStaffWord(player.displayName?.toString())
  }

  function staffDetected(player) {
    if (detectedStaff.has(player.username)) return
    detectedStaff.add(player.username)

    const rank = getRank(player)
    log(`STAFF → [${rank}] ${player.username}`, 'staff')
  }

  function checkStaffOnline() {
    if (!ready || !config.enableStaffCheck) return

    log('Checking staff...', 'wait')

    let found = false

    for (const name in bot.players) {
      const p = bot.players[name]
      if (p && isStaff(p)) {
        staffDetected(p)
        found = true
      }
    }

    if (!found) log('No staff online', 'ok')
  }

  /* ================= AFK ================= */

  function startAfkMovement() {
    setInterval(() => {
      if (!bot.entity) return

      const actions = ['jump','forward','left','right','sneak']
      const action = actions[Math.floor(Math.random() * actions.length)]
      const time = 400 + Math.random() * 1200

      bot.setControlState(action, true)
      setTimeout(() => bot.setControlState(action, false), time)

      bot.look(
        bot.entity.yaw + (Math.random() - 0.5),
        bot.entity.pitch + (Math.random() - 0.5),
        true
      )

    }, 9000 + Math.random() * 6000)
  }

  /* ================= SEQUENCE ================= */

  async function runSequence() {

    log('Joined server', 'ok')

    await sleep(3000)

    if (config.command) {
      log(`Running → ${config.runCommand}`, 'cmd')
      bot.chat(config.runCommand)
    }

    await sleep(10000)

    log('Movement started', 'afk')
    startAfkMovement()

    await sleep(10000)

    checkStaffOnline()

    if (detectedStaff.size > 0) {
      await sleep(10000)
      safeLeave('Staff online')
    }
  }

  /* ================= EVENTS ================= */

  bot.once('spawn', async () => {
    ready = true          // ⭐ allow staff detection now
    detectedStaff.clear()
    left = false
    await runSequence()
  })

  bot.on('playerJoined', player => {
    if (!ready) return    // ⭐ FIXED ORDER
    if (isStaff(player)) staffDetected(player)
  })

  if (config.enableChatLog) {
    bot.on('chat', (u, m) => log(`<${u}> ${m}`, 'chat'))
    bot.on('messagestr', m => log(m, 'server'))
  }

  /* ================= REJOIN (1 HOUR) ================= */

  bot.on('end', () => {
    const delay = 20 * 60 * 1000 // ⭐ 20 min
    log('Reconnecting in 20min...', 'wait')
    setTimeout(createBot, delay)
  })

  bot.on('error', err => log(err.message, 'staff'))
}

/* ================= START ================= */

log('Booting bot...', 'info')
createBot()
