// ═══════════════════════════════════════════════════════════════════════════════
// VIRTUSIM-BOT - WhatsApp Bot
// ═══════════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTS AND DEPENDENCIES
// ═══════════════════════════════════════════════════════════════════════════════

const fs = require("fs");
const path = require('path');

const { getBuffer, fetchJson } = require("./utils/utils");
const { topupAtlantic, cancelAtlanticDeposit, clearExpiredAtlanticDeposit, confirmTopupAtlantic } = require('./utils/topup');

function getConfig() {
    const configPath = path.join(__dirname, 'config', 'setting.json');
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function formatToRupiah(amount) {
    let formatted = '';
    const reversed = amount.toString().split('').reverse().join('');
    for (let i = 0; i < reversed.length; i++)
        if (i % 3 === 0) formatted += reversed.substr(i, 3) + '.';
    return formatted.split('', formatted.length - 1).reverse().join('');
}

const dbPath = path.join(__dirname, 'database');
const userFile = path.join(dbPath, 'users.json');
const orderFile = path.join(__dirname, 'database', 'order.json');
if (!fs.existsSync(dbPath)) fs.mkdirSync(dbPath);
if (!fs.existsSync(userFile)) fs.writeFileSync(userFile, JSON.stringify({}), 'utf8');

function getUser(phone) {
    const users = JSON.parse(fs.readFileSync(userFile, 'utf8'));
    return users[phone];
}
function setUser(phone, data) {
    const users = JSON.parse(fs.readFileSync(userFile, 'utf8'));
    users[phone] = data;
    fs.writeFileSync(userFile, JSON.stringify(users, null, 2), 'utf8');
}
function readOrders() {
    if (!fs.existsSync(orderFile)) return {};
    return JSON.parse(fs.readFileSync(orderFile));
}
function writeOrders(orders) {
    fs.writeFileSync(orderFile, JSON.stringify(orders, null, 2));
}
function addOrder(userId, orderObj) {
    const orders = readOrders();
    if (!orders[userId]) orders[userId] = [];
    orders[userId].push(orderObj);
    writeOrders(orders);
}
function updateOrderStatus(userId, orderId, status) {
    const orders = readOrders();
    if (!orders[userId]) return;
    if (status !== 1) {
        orders[userId] = orders[userId].filter(o => o.id != orderId);
    } else {
        const order = orders[userId].find(o => o.id == orderId);
        if (order) order.status = status;
    }
    writeOrders(orders);
}
function getOrderById(userId, orderId) {
    const orders = readOrders();
    if (!orders[userId]) return null;
    return orders[userId].find(o => o.id == orderId);
}
function increaseUserBalance(userId, amount) {
    const users = JSON.parse(fs.readFileSync(userFile, 'utf8'));
    if (!users[userId]) return;
    users[userId].balance = (users[userId].balance || 0) + Number(amount);
    fs.writeFileSync(userFile, JSON.stringify(users, null, 2), 'utf8');
}
function decreaseUserBalance(userId, amount) {
    const users = JSON.parse(fs.readFileSync(userFile, 'utf8'));
    if (!users[userId]) return;
    users[userId].balance = (users[userId].balance || 0) - Number(amount);
    fs.writeFileSync(userFile, JSON.stringify(users, null, 2), 'utf8');
}

module.exports = async(ClientBot, msg) => {
    try {
        const { type, quotedMessage } = msg;
        if (msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const chats = (type === 'conversation' && msg.message.conversation) ? msg.message.conversation :
                     (type === 'imageMessage') && msg.message.imageMessage.caption ? msg.message.imageMessage.caption :
                     (type === 'videoMessage') && msg.message.videoMessage.caption ? msg.message.videoMessage.caption :
                     (type === 'extendedTextMessage') && msg.message.extendedTextMessage.text ? msg.message.extendedTextMessage.text :
                     (type === 'buttonsResponseMessage') && quotedMessage.fromMe && msg.message.buttonsResponseMessage.selectedButtonId ? msg.message.buttonsResponseMessage.selectedButtonId :
                     (type === 'templateButtonReplyMessage') && quotedMessage.fromMe && msg.message.templateButtonReplyMessage.selectedId ? msg.message.templateButtonReplyMessage.selectedId :
                     (type === 'messageContextInfo') ? (msg.message.buttonsResponseMessage?.selectedButtonId || msg.message.listResponseMessage?.singleSelectReply.selectedRowId) :
                     (type == 'listResponseMessage') && quotedMessage.fromMe && msg.message.listResponseMessage.singleSelectReply.selectedRowId ? msg.message.listResponseMessage.singleSelectReply.selectedRowId : "";


        const detectedPrefix = chats.match(/^[°•π÷×¶∆£¢€¥®=????+✓_=|~!?@#%^&.©^]/gi)?.[0] || "";
        const command = chats.replace(detectedPrefix, '').trim().split(/\s+/)[0].toLowerCase();

        const args = chats.trim().split(/ +/).slice(1);
        const q = args.join(" ");
        const isGroup = msg.key.remoteJid.endsWith('@g.us');
        const sender = isGroup ? (msg.key.participant ? msg.key.participant : msg.participant) : msg.key.remoteJid;

        if(getConfig().is_need_whitelist){
            const senderNumber = msg.key.participant ? msg.key.participant.split('@')[0] : msg.key.remoteJid.split('@')[0];
            const whitelist = getConfig().whitelist_phone_number_user || [];

            if (!whitelist.includes(senderNumber)) {
                return ClientBot.sendMessage(
                    msg.key.remoteJid, 
                    { 
                        text: `❌ Maaf, Anda tidak memiliki izin untuk menggunakan bot ini. \n\nSilahkan hubungi owner ${getConfig().owner_phone_number ? `dinomor ${getConfig().owner_phone_number} ` : ''}untuk mendapatkan akses.` 
                    }
                );
            }
        }
        // ═══════════════════════════════════════════════════════════════════════════════
        // REPLY FUNCTIONS
        // ═══════════════════════════════════════════════════════════════════════════════
        const reply = (teks) => {
            ClientBot.sendMessage(from, { text: teks }, { quoted: msg });
        };

        // Mention handling
        const mentionByTag = type == "extendedTextMessage" && msg.message.extendedTextMessage.contextInfo != null ? msg.message.extendedTextMessage.contextInfo.mentionedJid : [];
        const mentionByReply = type == "extendedTextMessage" && msg.message.extendedTextMessage.contextInfo != null ? msg.message.extendedTextMessage.contextInfo.participant || "" : "";
        const mention = typeof(mentionByTag) == 'string' ? [mentionByTag] : mentionByTag;
        mention != undefined ? mention.push(mentionByReply) : [];

        // ═══════════════════════════════════════════════════════════════════════════════
        // COMMAND HANDLERS
        // ═══════════════════════════════════════════════════════════════════════════════
        switch (command) {
            // ═══════════════════════════════════════════════════════════════════════════════
            // BASIC MENU COMMANDS
            // ═══════════════════════════════════════════════════════════════════════════════
            case 'start': {
                let teks = `▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭
VirtuSIM menyediakan layanan nomor virtual untuk berbagai 
kebutuhan verifikasi seperti WhatsApp, Telegram, Instagram, 
dan banyak lagi.

Ketik .menu untuk melihat semua layanan yang tersedia!

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭
\`Created By: VirtuSIM\`
`;

                ClientBot.sendMessage(from, { text: teks }, { quoted: msg });
            }
            break;
            
            case 'menu':
            case 'mainmenuv2': {
                ClientBot.nokos = ClientBot.nokos ? ClientBot.nokos : {};

                if (args[0] && args[0] !== 'cs' && (!getConfig().apikey || getConfig().apikey.trim().length === 0) && (!getConfig().apikeyAtlantic || getConfig().apikeyAtlantic.trim().length === 0)) {
                    let teks = `❌ \*API KEY BELUM DISET\*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

Untuk menggunakan layanan ini, Anda harus mengatur API Key terlebih dahulu.

Hubungi Admin untuk melanjutkan proses ini.

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                    return reply(teks);
                }

                switch (args[0]) {

                    case 'profile': {
                        const user = getUser(sender);
                        if (!user) {
                            return reply('❌ Akun belum terdaftar. Silahkan ketik *.verify* untuk mendaftar akun Anda.');
                        }
                        let teks = `*Profile Account*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭
┣❏ *👤 Name* : ${user.name}
┣❏ *📱 Phone* : ${user.phone.split('@')[0]}
┣❏ *💰 Balance* : Rp ${formatToRupiah(Number(user.balance) || 0)}
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;
                        reply(teks);
                    }
                        break;

                    case 'cs': {
                        ClientBot.sendMessage(from, {
                            image: fs.readFileSync(path.join(__dirname, 'assets/logo.jpg')),
                            caption: '━━━✦✧✦━━━\n✨ Customer Service ✨\n━━━✦✧✦━━━\n\nFor support, contact us:\n🔗 https://t.me/virtusim_telegram_bot\n\nWe\'re here to help you 24/7!\n━━━✦✧✦━━━'
                        }, { quoted: msg });
                        }
                        break;
                    
                    case 'topup': {
                        const user = getUser(sender);
                        if (!user) {
                            return reply('❌ Akun belum terdaftar. Silahkan ketik *.verify* untuk mendaftar akun Anda sebelum topup.');
                        }
                        
                        let teks = `✦✧✦ *TOPUP SALDO* ✦✧✦

Untuk melakukan topup saldo, ketik:
.topup [jumlah]

Contoh:
.topup 20000

Minimal topup Rp5.000

Saldo akan otomatis masuk setelah pembayaran berhasil.
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭`;
                        reply(teks);
                    }
                    break;

                    case 'country': {

                        const user = getUser(sender);
                        if (!user) {
                            return reply('❌ Akun belum terdaftar. Silahkan ketik *.verify* untuk mendaftar akun Anda sebelum topup.');
                        }
                        
                        if (!args[1]) {
                            try {
                                const params = {
                                    api_key: getConfig().apikey,
                                    action: 'list_country'
                                };

                                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                                if (!response.status) {
                                    return reply(`❌ Gagal memuat daftar negara: \n\n${response.msg || response.data.msg || 'Terjadi kesalahan pada server'}`);
                                }

                                let teks = `*LIST NEGARA*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

Silahkan pilih negara untuk order nomor virtual:

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                                const sections = [{
                                    title: "Pilih Negara",
                                    rows: response.data
                                        .sort((a, b) => a.country_name.localeCompare(b.country_name))
                                        .map(country => ({
                                        title: country.country_name,
                                        rowId: `mainmenuv2 country ${country.country_name}`,
                                        description: `Order nomor virtual ${country.country_name}`
                                    }))
                                }];

                                const listMessage = {
                                    text: teks,
                                    buttonText: "Klik Disini",
                                    sections
                                };

                                ClientBot.sendMessage(from, listMessage);
                            } catch (error) {
                                reply("❌ Terjadi kesalahan saat memuat daftar negara. Silahkan coba lagi nanti.");
                            }
                        } else if (args[1] && !args[2]) {
                            try {
                                const countryName = args[1];
                                const params = {
                                    api_key: getConfig().apikey,
                                    action: 'list_operator',
                                    country: countryName
                                };

                                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                                if (!response.status) {
                                    return reply(`❌ Gagal memuat daftar operator: \n\n${response.msg || response.data.msg || 'Terjadi kesalahan pada server'}`);
                                }

                                let teks = `*LIST OPERATOR*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

Negara: *${countryName}*

Silahkan pilih operator:

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                                const sections = [{
                                    title: "Pilih Operator",
                                    rows: response.data.map(operator => ({
                                        title: operator.charAt(0).toUpperCase() + operator.slice(1),
                                        rowId: `mainmenuv2 country ${countryName} ${operator}`,
                                        description: `Operator ${operator} untuk ${countryName}`
                                    }))
                                }];

                                const listMessage = {
                                    text: teks,
                                    buttonText: "Klik Disini",
                                    sections
                                };

                                ClientBot.sendMessage(from, listMessage);
                            } catch (error) {
                                reply("❌ Terjadi kesalahan saat memuat daftar operator. Silahkan coba lagi nanti.");
                            }
                        } else if (args[1] && args[2] && !args[3]) {

                            try {
                                const countryName = args[1];
                                const operator = args[2];
                                const params = {
                                    api_key: getConfig().apikey,
                                    action: 'services',
                                    country: countryName,
                                    operator: operator
                                };

                                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                                if (!response.status) {
                                    return reply(`❌ Gagal memuat daftar layanan: \n\n${response.msg || response.data.msg || 'Terjadi kesalahan pada server'}`);
                                }

                                let teks = `*LIST SERVICES*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

Negara: *${countryName}*
Operator: *${operator}*

Silahkan pilih layanan:

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭
*\Created By: VirtuSIM\*
`;
                                
                                const user = getUser(sender);
                                const userBalance = Number(user?.balance || 0);
                                const sections = [{
                                    title: "Pilih Layanan",
                                    rows: response.data.map(service => {
                                        let disabled = userBalance < service.price;
                                        let desc = `💵 Rp ${formatToRupiah(service.price)} | 📦 Stok: ${service.tersedia}`;
                                        if (disabled) {
                                            desc += `\n❌ Saldo tidak mencukupi. Anda tidak dapat memilih layanan ini.`;
                                        }
                                        // Send price as part of args
                                        return {
                                            title: service.name,
                                            rowId: disabled ? undefined : `mainmenuv2 country ${countryName} ${operator} ${service.id} ${service.price}`,
                                            description: desc
                                        };
                                    })
                                }];
                                const listMessage = {
                                    text: teks,
                                    buttonText: "Klik Disini",
                                    sections
                                };
                                ClientBot.sendMessage(from, listMessage);
                            } catch (error) {
                                reply("❌ Terjadi kesalahan saat memuat daftar layanan. Silahkan coba lagi nanti.");
                            }
                        } else if (args[1] && args[2] && args[3] && args[4]) {
                            try {
                                const countryName = args[1];
                                const operator = args[2];
                                const serviceId = args[3];
                                const price = args[4];

                                const params = {
                                    api_key: getConfig().apikey,
                                    action: 'order',
                                    operator: operator,
                                    service: serviceId
                                };
                                
                                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);
                                if (!response.status) {
                                    return reply(`❌ Gagal membuat order: \n\n${response.msg || response.data.msg || 'Terjadi kesalahan pada server'}`);
                                }
                                
                                decreaseUserBalance(sender, price);

                                addOrder(sender, {
                                    id: response.data.id,
                                    service_id: response.data.service_id,
                                    service_name: response.data.service_name,
                                    operator: response.data.operator,
                                    country: countryName,
                                    price: price,
                                    created_at: new Date().toISOString()
                                });

                                let teks = `*BERHASIL MEMBUAT ORDER*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

┣❏ *🆔 ID Order*: ${response.data.id}
┣❏ *🛠️ Service*: ${response.data.service_name} (${response.data.service_id})
┣❏ *📍 Number*: *+${response.data.number}*
┣❏ *📛 Operator*: ${response.data.operator}
┣❏ *🌍 Country*: ${countryName}
┣❏ *💰 Price*: Rp ${formatToRupiah(price)}
┣❏ *📊 Status*: Pending

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

*INSTRUKSI:*
• Klik Ready untuk mulai menerima OTP
• Klik Cancel jika ingin membatalkan order

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭ 

\`Created By: VirtuSIM\`
`;

                                ClientBot.sendMessage(from, {
                                    text: teks,
                                    buttons: [
                                        { 
                                            buttonId: `otp set_status ${response.data.id} 1`, 
                                            buttonText: { 
                                                displayText: "🟢 Ready OTP" 
                                            }, 
                                            type: 1 
                                        },
                                        {
                                            buttonId: `otp set_status ${response.data.id} 2`,
                                            buttonText: {
                                                displayText: "🔴 Cancel Order"
                                            },
                                            type: 1
                                        }
                                    ],
                                    headerType: 1
                                }, { quoted: msg });

                            } catch (error) {
                                reply("❌ Terjadi kesalahan saat membuat order. Silahkan coba lagi nanti.");
                            }
                        }
                        break;
                    }
                    
                    default: {
                        let teks = `✦✧✦ *VIRTUSIM* ✦✧✦
                        
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

Silahkan Pilih Menu :

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                        const sections = [{
                            title: "Klik untuk memilih menu",
                            rows: [
                                {
                                    title: "Order Number",
                                    rowId: "mainmenuv2 country",
                                    description: "Start order number."
                                },
                                {
                                    title: "Topup",
                                    rowId: "mainmenuv2 topup",
                                    description: "Topup your balance."
                                },
                                {
                                    title: "Check Profile & Balance",
                                    rowId: "mainmenuv2 profile",
                                    description: "See Profile & Balance."
                                },
                                {
                                    title: "Call Customer Service",
                                    rowId: "mainmenuv2 cs",
                                    description: "Contact our customer service for assistance."
                                }
                            ]
                        }];

                        const listMessage = {
                            text: teks,
                            buttonText: "Pilih Menu",
                            sections
                        };

                        ClientBot.sendMessage(from, listMessage);
                        break;
                    }
                }
                break;
            }
            
            case 'otp': {
                switch (args[0]) {
                    case 'set_status': {
                        
                        if (!args[1]) return reply("❌ Masukan ID order!");
                        if (!args[2]) return reply("❌ Masukan status code!");

                        const orderId = args[1];
                        const statusCode = parseInt(args[2]);

                        const params = {
                            api_key: getConfig().apikey,
                            action: 'status',
                            id: orderId
                        };

                        const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                        if (!response.status) {
                            return reply(`❌ Order tidak ditemukan atau sudah expired.`);
                        }

                        const order = response.data;

                        if (order.status === 'Error' || order.status === 'error') {
                            return reply(`❌ *Check* \n\n🆔 Order ID: *${order.id}*\n\nOrder ini sudah dibatalkan atau expired. Silahkan buat order baru.`);
                        }


                        const validStatuses = [1, 2, 3, 4];
                        if (!validStatuses.includes(statusCode)) {
                            return reply("❌ Status code tidak valid! (1=ready, 2=cancel, 3=resend, 4=finish)");
                        }

                        try {
                            const params = {
                                api_key: getConfig().apikey,
                                action: 'set_status',
                                id: orderId,
                                status: statusCode
                            };

                            const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                            if (!response.status) {
                                return reply(`❌ Gagal \n\n${(response.msg || response.data.msg) || 'Terjadi kesalahan pada server'}`);
                            }

                            if (statusCode === 2) {
                                const order = getOrderById(sender, orderId);
                                increaseUserBalance(sender, order.price);
                            }
                            updateOrderStatus(sender, orderId, statusCode);
                            
                            let statusText = '';
                            let responseMsg = '';
                            switch (statusCode) {
                                case 1:
                                    statusText = 'Ready - Siap menerima OTP';
                                    responseMsg = 'Berhasil ubah status menjadi ready';
                                    break;
                                case 2:
                                    statusText = 'Cancelled - Order dibatalkan';
                                    responseMsg = 'Sukses batalkan orderan';
                                    break;
                                case 3:
                                    statusText = 'Resend - Request OTP ulang';
                                    responseMsg = 'Sukses resend otp';
                                    break;
                                case 4:
                                    statusText = 'Finished - Order selesai';
                                    responseMsg = 'Berhasil menyelesaikan orderan';
                                    break;
                            }

                            let teks = `✅ *Berhasil*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

┣❏ *🆔 Order ID*: ${orderId}
┣❏ *📊 Status*: ${statusText}
┣❏ *📝 Response*: ${responseMsg}

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                            if (statusCode === 1 || statusCode === 3) {
                                teks += `\n\n📱 *Tip*: Ketik \`otp ${orderId}\` untuk memeriksa OTP \natau klik tombol Cek OTP dibawah.`;
                                ClientBot.sendMessage(from, {
                                    text: teks,
                                    buttons: [
                                        {
                                            buttonId: `otp ${orderId}`,
                                            buttonText: {
                                                displayText: "🟢 Cek OTP"
                                            },
                                            type: 1
                                        }
                                    ],
                                    headerType: 1
                                }, { quoted: msg });
                                return;
                            }
                            reply(teks);

                        } catch (error) {
                            console.log(error, "Error setting order status");
                            reply("❌ Terjadi kesalahan saat mengubah status. Silahkan coba lagi nanti.");
                        }
                        break;
                    }

                    default: {
                        if (args[0] && /^\d+$/.test(args[0])) {
                            const orderId = args[0];

                            try {
                                const params = {
                                    api_key: getConfig().apikey,
                                    action: 'status',
                                    id: orderId
                                };

                                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                                if (!response.status) {
                                    return reply(`❌ Order tidak ditemukan atau sudah expired.`);
                                }

                                const order = response.data;

                                if (order.status === 'Error' || order.status === 'error') {
                                    return reply(`❌ *Check* \n\n🆔 Order ID: *${order.id}*\n\nOrder ini sudah dibatalkan atau expired. Silahkan buat order baru.`);
                                }

                                let message = `📋 *STATUS ORDER*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

🆔 Order ID: *${order.id}*
📱 Number: *+${order.number || order.data}*
🛍️ Service: *${order.service_name}*
📊 Status: *${order.status}*
`;

                                if (order.sms && order.sms !== '-' && order.sms !== null) {
                                    message += `📨 SMS/OTP: *${order.sms}*\n`;
                                } else {
                                    message += `📨 SMS/OTP: _Belum tersedia_\n`;
                                }

                                const createdTime = new Date(order.created_at || Date.now()).getTime();
                                const currentTime = Date.now();
                                const elapsedMinutes = Math.floor((currentTime - createdTime) / (1000 * 60));
                                const remainingTime = Math.max(0, 19 - elapsedMinutes);
                                message += `⏰ Waktu tersisa: ${remainingTime} menit\n`;

                                message += `\n▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭\n\n`;

                                let buttons = [];

                                if (order.status === 'pending') {
                                    message += `Klik Ready untuk mulai menerima OTP atau Cancel untuk membatalkan order ini.`;
                                    message += `\n\n▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭\n\n\`Created By: VirtuSIM\``;

                                    buttons = [
                                        {
                                            buttonId: `otp set_status ${order.id} 1`,
                                            buttonText: {
                                                displayText: "🟢 Ready OTP"
                                            },
                                            type: 1
                                        },
                                        {
                                            buttonId: `otp set_status ${order.id} 2`,
                                            buttonText: {
                                                displayText: "🔴 Cancel Order"
                                            },
                                            type: 1
                                        }
                                    ]
                                    
                                } else if (order.sms && order.sms !== '-' && order.sms !== null) {
                                    message += `Klik Resend untuk meminta pengiriman ulang OTP atau Finish untuk menyelesaikan Order ini.`;
                                    message += `\n\n▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭\n\n\`Created By: VirtuSIM\``;

                                    buttons = [
                                        {
                                            buttonId: `otp set_status ${order.id} 3`,
                                            buttonText: {
                                                displayText: "🟢 Resend OTP"
                                            },
                                            type: 1
                                        },
                                        {
                                            buttonId: `otp set_status ${order.id} 4`,
                                            buttonText: {
                                                displayText: "🟢 Selesaikan Order"
                                            },
                                            type: 1
                                        }
                                    ]
                                } else {
                                    message += `Klik Cek Ulang OTP untuk memeriksa status OTP kembali atau Cancel untuk membatalkan order ini.`;
                                    message += `\n\n▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭\n\n\`Created By: VirtuSIM\``;

                                    buttons = [
                                        {
                                            buttonId: `otp ${orderId}`,
                                            buttonText: {
                                                displayText: "🟢 Cek Ulang OTP"
                                            },
                                            type: 1
                                        },
                                        {
                                            buttonId: `otp set_status ${order.id} 2`,
                                            buttonText: {
                                                displayText: "🔴 Cancel Order"
                                            },
                                            type: 1
                                        }
                                    ]
                                }

                                ClientBot.sendMessage(from, {
                                    text: message,
                                    buttons: buttons,
                                    headerType: 1
                                }, { quoted: msg });
                                
                            } catch (error) {
                                console.log(error, "Error fetching order status");
                                reply("❌ Terjadi kesalahan saat mengecek status order.");
                            }
                        } else {
                            reply(`❌ Format tidak valid!`)
                        }
                        break;
                    }
                }
                break;
            }
            case 'cancel': {
                if (!args[0]) {
                    return reply("❌ Format tidak valid!\n\n*Penggunaan:*\n`cancel [orderID]`\n\nContoh:\n`cancel 12345`");
                }

                if (!/^\d+$/.test(args[0])) {
                    return reply("❌ Order ID harus berupa angka!");
                }

                const orderId = args[0];

                const params = {
                    api_key: getConfig().apikey,
                    action: 'status',
                    id: orderId
                };

                const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                if (!response.status) {
                    return reply(`❌ Order tidak ditemukan atau sudah expired.`);
                }

                const order = response.data;

                if (order.status === 'Error' || order.status === 'error') {
                    return reply(`❌ *Check* \n\n🆔 Order ID: *${order.id}*\n\nOrder ini sudah dibatalkan atau expired. Silahkan buat order baru.`);
                }

                try {
                    const params = {
                        api_key: getConfig().apikey,
                        action: 'set_status',
                        id: orderId,
                        status: 2
                    };

                    const response = await fetchJson(`${getConfig().baseUrl}/json.php?${new URLSearchParams(params)}`);

                    if (!response.status) {
                        return reply(`❌ Gagal membatalkan order \n\n${response.msg || response.data?.msg || 'Terjadi kesalahan pada server'}`);
                    }

                    const order = getOrderById(sender, orderId);

                    increaseUserBalance(sender, order.price);
                    updateOrderStatus(sender, orderId, 2);

                    const successMessage = `✅ *ORDER DIBATALKAN*
▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

┣❏ *🆔 Order ID*: ${orderId}
┣❏ *📊 Status*: Cancelled - Order dibatalkan
┣❏ *📝 Response*: Sukses batalkan orderan

▬▭▬▭▬▭ ✦✧✦ ▬▭▬▭▬▭

\`Created By: VirtuSIM\`
`;

                    reply(successMessage);

                    if (ClientBot.nokos[sender]) {
                        clearTimeout(ClientBot.nokos[sender][1]);
                        delete ClientBot.nokos[sender];
                    }

                } catch (error) {
                    console.log(error, 'Error cancelling order');
                    reply("❌ Terjadi kesalahan saat membatalkan order. Silahkan coba lagi nanti.");
                }
                break;
            }
            case 'verify': {
                if (getUser(sender)) {
                    return reply('✅ Akun sudah terdaftar.');
                }
                const name = msg.pushName || sender;
                setUser(sender, {
                    name,
                    phone: sender.split('@')[0],
                    balance: 0
                });
                reply('✅ Akun berhasil diverifikasi dan didaftarkan! \n\n Ketik .menu untuk melihat semua layanan yang tersedia!');
            }
            break;
            case 'topup': {
                if (!args[0]) {
                    return reply('Format: .topup <amount>. Contoh: .topup 20000');
                }
                const amount = parseInt(args[0]);
                if (isNaN(amount) || amount < 5000) {
                    return reply('❌ Minimal topup Rp5.000');
                }
                const fee = getConfig().fee_topup || 0;
                const total = amount + fee;
                await clearExpiredAtlanticDeposit(sender);
                const result = await topupAtlantic(sender, amount, total);
                if (!result.status) {
                    return reply("❌ Gagal melakukan topup \n\n" + result.message);
                }

                await ClientBot.sendMessage(from, {
                    image: Buffer.from(result.qrBuffer, 'base64'),
                    caption: `🟢 *Scan QR untuk Topup!* 🟢

💸 Jumlah Topup: *Rp${formatToRupiah(amount)}*
🔖 Total Bayar: *Rp${formatToRupiah(total)}*

⏳ *Berlaku 10 Menit*
❌ Ketik *.canceltopup* untuk membatalkan
🔔 Ketik *.confirmtopup* untuk konfirmasi pembayaran
`
                }, { quoted: msg });
                return;
            }
            case 'canceltopup': {
                const result = await cancelAtlanticDeposit(sender);
                if (!result.status) {
                    return reply(result.message);
                }
                return reply('✅ Topup berhasil dibatalkan.');
            }
            break;

            case 'confirmtopup': {
                const result = await confirmTopupAtlantic(sender);
                return reply(result.message);
            }
            break;

            case 'profileowner': {
                if (getUser(sender)?.phone != getConfig().owner_phone_number) return 
                let response = await fetchJson(`${getConfig().baseUrl}/json.php?api_key=${getConfig().apikey}&action=balance`);
                if (!response.status) return reply(response.data.msg);
                let teks = `\*Profile Account\*
━━━━━━━━━━━━━━
┣❏ \*👤 Name\* : ${String(response.full_name).replace(/[<>&'"]/g, '')}
┣❏ \*🆔 Username\* : ${String(response.username).replace(/[<>&'"]/g, '')}
┣❏ \*✉️ Email\* : ${String(response.email).replace(/[<>&'"]/g, '')}
┣❏ \*📱 Whatsapp\* : ${String(response.whatsapp).replace(/[<>&'"]/g, '')}
┣❏ \*💰 Balance \* : Rp ${formatToRupiah(Number(response.balance) || 0)}
━━━━━━━━━━━━━━
`;
                reply(teks);
            }
            break;
        }
    } catch (err) {
        console.error('Error:', err);
        ClientBot.sendMessage(msg.key.remoteJid, { text: "Terjadi kesalahan dalam memproses pesan." }, { quoted: msg });
    }
};
