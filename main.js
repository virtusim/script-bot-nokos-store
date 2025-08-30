const { default: makeWASocket, makeInMemoryStore, useMultiFileAuthState } = require("baileys");
const chalk = require("chalk");
const readline = require("readline");
const pino = require("pino");
const figlet = require("figlet");
const moment = require("moment");
const { setColor, hotReload, formatMessage } = require("./utils/utils.js");

const time = moment().format("HH:mm:ss DD/MM/YYYY");

function question(text) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => rl.question(text, (answer) => {
    rl.close();
    resolve(answer);
  }));
}

async function startBot() {
  console.log(
      chalk.bold.blue(
          figlet.textSync("VIRTUSIM", {
            font: "Sub-Zero",
            horizontalLayout: "default",
            vertivalLayout: "default",
            whitespaceBreak: false,
          })
      )
  );

  require("./index");
  hotReload("../index", (module) =>
      console.log(
          chalk.blueBright("[ VirtuSIM ]  ") +
          time +
          chalk.yellowBright(` "${module}" has been updated!`)
      )
  );

  const store = makeInMemoryStore({
    logger: pino().child({ level: "silent", stream: "store" }),
  });
  const { state, saveCreds } = await useMultiFileAuthState("./session");

  const ClientBot = makeWASocket({
    logger: pino({ level: "silent" }),
    printQRInTerminal: false, 
    auth: state,
    browser: ["Ubuntu", "Chrome", "20.0.04"],
  });

  if (!ClientBot.authState.creds.registered) {
    console.log(setColor("\n🔐 WhatsApp Authentication Options:", "cyan"));
    console.log(setColor("1. Scan the QR codes below with your WhatsApp", "green"));
    console.log(setColor("2. Or use pairing code (enter phone number below)", "green"));
    console.log(setColor("═".repeat(50), "gray"));
    
    try {
      const phoneNumber = await question(
          setColor("📱 Enter your bot's WhatsApp number (start with 62):\n", "yellow")
      );
      
      if (phoneNumber && phoneNumber.trim()) {
        const code = await ClientBot.requestPairingCode(phoneNumber.trim());
        console.log(setColor("═".repeat(50), "gray"));
        console.log(setColor("📱 Phone number:", "cyan"), setColor(phoneNumber.trim(), "white"));
        console.log(setColor("🔑 Pairing code:", "cyan"), setColor(code, "green"));
        console.log(setColor("═".repeat(50), "gray"));
        console.log(setColor("💡 Enter this code in your WhatsApp: Settings > Linked Devices > Link a Device", "yellow"));
      } 
    } catch (error) {
      console.log(setColor("❌ Error with pairing code.", "red"));
    }
  }

  ClientBot.ev.on("connection.update", ({ connection }) => {
    if (connection === "open" || connection === "connecting") {
      console.log(setColor("═".repeat(60), "gray"));
      console.log(
          setColor("🟢 CONNECTION ", "green") + 
          setColor(connection.toUpperCase(), "white") + 
          setColor(" FOR ", "green") + 
          setColor(`+${ClientBot.user?.id?.split(":")[0]}`, "cyan") +
          (ClientBot.user?.name ? setColor(" => " + ClientBot.user?.name, "yellow") : "")
      );
      console.log(setColor("═".repeat(60), "gray"));
    }
    if (connection === "close") {
      console.log(setColor("🔴 Connection closed. Restarting bot...", "red"));
      console.log(setColor("💡 Tip: Delete session folder if you want to re-authenticate", "yellow"));
      startBot();
    }
  });

  store.bind(ClientBot.ev);

  ClientBot.ev.on("messages.upsert", async (m) => {
    if (!m.messages) return;
    let msg = m.messages[0];
    if (msg.key?.remoteJid === "status@broadcast") return;
    msg = formatMessage(ClientBot, msg);
    require("./index")(ClientBot, msg, m, store);
  });

  ClientBot.ev.process(async (events) => {
    if (events["presence.update"]) {
      await ClientBot.sendPresenceUpdate("available");
    }
    if (events["messages.upsert"]) {
      for (const msg of events["messages.upsert"].messages) {
        if (msg.key.remoteJid === "status@broadcast" && !msg.message?.protocolMessage) {
          await ClientBot.readMessages([msg.key]);
        }
      }
    }
    if (events["creds.update"]) {
      await saveCreds();
    }
  });

  return ClientBot;
}

startBot();