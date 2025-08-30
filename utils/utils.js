const chalk = require('chalk')
const fs = require("fs");
const axios = require("axios");
const fetch = require("node-fetch");

const setColor = (text, color) => {
    return !color ? chalk.blue(text) : chalk.keyword(color)(text)
}

const uncache = (module = '.') => {
    return new Promise((resolve, reject) => {
        try {
            delete require.cache[require.resolve(module)]
            resolve()
        } catch (err) {
            reject(err)
        }
    })
}

const hotReload = (module, cb = () => { }) => {
    console.log(chalk.greenBright(`Module ${module} is now being watched for changes...`))
    
    fs.watchFile(require.resolve(module), async () => {
        await uncache(require.resolve(module))
        cb(module)
    })
}

const getBuffer = async (url, options) => {
    try {
        const res = await axios({
            method: "get",
            url,
            headers: {
                DNT: 1,
                "Upgrade-Insecure-Request": 1,
            },
            ...options,
            responseType: "arraybuffer",
        });
        return res.data;
    } catch (e) {
        console.log("Error :", e);
    }
};

const fetchJson = (url, options) =>
    new Promise(async (resolve, reject) => {
        fetch(url, options)
            .then((response) => response.json())
            .then((json) => {
                resolve(json);
            })
            .catch((err) => {
                reject(err);
            });
    });

const formatMessage = (client, message) => {
    message.isGroup = message.key.remoteJid.endsWith("@g.us");
    try {
        const messageType = Object.keys(message.message)[0];
        message.type = messageType;
    } catch {
        message.type = null;
    }
    try {
        const contextInfo = message.message[message.type].contextInfo;
        const quoted = contextInfo.quotedMessage;
        if (quoted && quoted["ephemeralMessage"]) {
            message.quotedMessage = quoted.ephemeralMessage.message;
        } else {
            message.quotedMessage = quoted;
        }
        message.hasQuotedMessage = true;
        message.quotedMessage.sender = contextInfo.participant;
        message.quotedMessage.fromMe =
            message.quotedMessage.sender === client.user.id.split(":")[0] + "@s.whatsapp.net";
        message.quotedMessage.type = Object.keys(message.quotedMessage)[0];
        const quotedMsg = message.quotedMessage;
        message.quotedMessage.content =
            (quotedMsg.type === "conversation" && quotedMsg.conversation) ||
            (quotedMsg.type === "imageMessage" && quotedMsg.imageMessage.caption) ||
            (quotedMsg.type === "documentMessage" && quotedMsg.documentMessage.caption) ||
            (quotedMsg.type === "videoMessage" && quotedMsg.videoMessage.caption) ||
            (quotedMsg.type === "extendedTextMessage" && quotedMsg.extendedTextMessage.text) ||
            (quotedMsg.type === "buttonsMessage" && quotedMsg.buttonsMessage.contentText) ||
            "";
        message.quotedMessage.id = contextInfo.stanzaId;
    } catch {
        message.quotedMessage = null;
        message.hasQuotedMessage = false;
    }
    
    try {
        const mentionedJids = message.message[message.type].contextInfo.mentionedJid;
        message.mentionedJids = mentionedJids;
    } catch {
        message.mentionedJids = [];
    }
    if (message.isGroup) {
        message.sender = message.participant;
    } else {
        message.sender = message.key.remoteJid;
    }
    if (message.key.fromMe) {
        message.sender = client.user.id.split(":")[0] + "@s.whatsapp.net";
    }
    message.from = message.key.remoteJid;
    message.timestamp = message.messageTimestamp;
    message.fromMe = message.key.fromMe;
    return message;
};


module.exports = { setColor, hotReload, getBuffer, fetchJson, formatMessage }