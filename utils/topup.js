const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const axios = require('axios');
const setting = require('../config/setting.json');
const constant = require("../config/constant");

const depositPath = path.join(__dirname, '..', 'database', 'topup.json');
const usersPath = path.join(__dirname, '..', 'database', 'users.json');

function readDepositSessions() {
    if (!fs.existsSync(depositPath)) return {};
    return JSON.parse(fs.readFileSync(depositPath));
}

function writeDepositSessions(sessions) {
    fs.writeFileSync(depositPath, JSON.stringify(sessions, null, 2));
}

function readUserSaldo() {
    if (!fs.existsSync(usersPath)) return {};
    return JSON.parse(fs.readFileSync(usersPath));
}

function writeUserSaldo(users) {
    fs.writeFileSync(usersPath, JSON.stringify(users, null, 2));
}

function addSaldoAtlantic(userId, amount) {
    const users = readUserSaldo();
    if (!users[userId]) {
        users[userId] = { balance: 0 };
    }
    users[userId].balance = (users[userId].balance || 0) + Number(amount);
    writeUserSaldo(users);
    return users[userId].balance;
}

function getAtlanticDepositSession(userId) {
    const sessions = readDepositSessions();
    const depositObj = sessions[userId];
    if (!depositObj || !depositObj.atlantic_id || !depositObj.expiry) return null;
    return depositObj;
}

function isAtlanticDepositExpired(depositObj) {
    return Date.now() > depositObj.expiry;
}

async function topupAtlantic(userId, amount, total) {
    const pending = getAtlanticDepositSession(userId);
    if (pending && !isAtlanticDepositExpired(pending)) {
        return { status: false, message: '🚫 Kamu masih punya pembayaran yang tertunda!\nKetik `.canceltopup` untuk membatalkan sesi top-up kamu.' };        
    }
    try {
        console.log(constant.IS_MOCK_ATLANTIC, 'IS_MOCK_ATLANTIC');
        if (constant.IS_MOCK_ATLANTIC){
            const reffId = Math.random().toString(36).substr(2, 10).toUpperCase();
            const expiredAt = Date.now() + 10 * 60 * 1000;
            const expiredTime = new Date(expiredAt).toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit' });
            const qrPath = path.join(__dirname, '..', 'assets', 'qris.jpg');
            const qrBuffer = fs.readFileSync(qrPath);
            const depositObj = {
                atlantic_id: 'MOCKED_ATLANTIC_ID_' + reffId,
                expiry: expiredAt,
                expiredTime,
                qr_string: 'MOCKED_QR_STRING',
                session: 'pending',
                userId,
                amount,
                total,
                reffId
            };
            const sessions = readDepositSessions();
            sessions[userId] = depositObj;
            writeDepositSessions(sessions);
            return { status: true, qrBuffer: qrBuffer.toString('base64'), depositObj };
        }
        
        const reffId = require("crypto").randomBytes(5).toString("hex").toUpperCase();
        const expiredAt = Date.now() + 10 * 60 * 1000;
        const expiredTime = new Date(expiredAt).toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit' });
        const body = new URLSearchParams();
        body.append("api_key", setting.apikeyAtlantic);
        body.append("reff_id", reffId);
        body.append("nominal", total);
        body.append("type", "ewallet");
        body.append("metode", "qrisfast");
        
        const response = await axios.post(setting.baseUrlAtlantic + 'deposit/create', body, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        
        if (!response.data.status) {
            return { status: false, message: response.data.message };
        }
        
        const qrString = response.data.data.qr_string;
        const qrBuffer = await QRCode.toBuffer(qrString, { margin: 2, scale: 10 });
        const depositObj = {
            atlantic_id: response.data.data.id,
            expiry: expiredAt,
            expiredTime,
            qr_string: qrString,
            session: 'pending',
            userId,
            amount,
            reffId
        };
        const sessions = readDepositSessions();
        sessions[userId] = depositObj;
        writeDepositSessions(sessions);
        return { 
            status: true, 
            qrBuffer: qrBuffer.toString('base64'), 
            depositObj 
        };
    } catch (error) {
        return { 
            status: false, 
            message: error.message 
        };
    }
}

async function cancelAtlanticDeposit(userId) {
    const depositObj = getAtlanticDepositSession(userId);
    if (!depositObj) {
        return {
            status: false,
            message: '🚫 Tidak ada deposit yang sedang menunggu konfirmasi.\nSilakan mulai topup baru jika ingin menambah saldo.'
        };
    }
    
    try {
        
        if(constant.IS_MOCK_ATLANTIC){
            const sessions = readDepositSessions();
            delete sessions[userId];
            writeDepositSessions(sessions);
            return { status: true, message: 'Deposit cancelled.' };
        }
        
        const body = new URLSearchParams();
        body.append("api_key", setting.apikeyAtlantic);
        body.append("id", depositObj.atlantic_id);
        const response = await axios.post(setting.baseUrlAtlantic + 'deposit/cancel', body, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        
        if (!response.data.status) {
            return {
                status: false,
                message: `❌ *Gagal membatalkan deposit!*\n\n${response.data.message}`
            };
        }
    } catch (e) {
        console.log(e, 'Error cancelling Atlantic deposit');
    }
    const sessions = readDepositSessions();
    delete sessions[userId];
    writeDepositSessions(sessions);
    return { status: true, message: 'Deposit cancelled.' };
}

function clearExpiredAtlanticDeposit(userId) {
    const depositObj = getAtlanticDepositSession(userId);
    if (depositObj && isAtlanticDepositExpired(depositObj)) {
        cancelAtlanticDeposit(userId);
        return true;
    }
    return false;
}

async function confirmTopupAtlantic(userId) {
    const depositObj = getAtlanticDepositSession(userId);
    if (!depositObj) {
        return {
            status: false,
            message: '🚫 Tidak ada topup yang sedang berlangsung.'
        };
    }
    try {
        const body = new URLSearchParams();
        body.append("api_key", setting.apikeyAtlantic);
        body.append("id", depositObj.atlantic_id);
        let statusJson;
        if (constant.IS_MOCK_ATLANTIC) {
            statusJson = {
                data: {
                    status: "success"
                }
            };
        } else {
            const response = await axios.post(setting.baseUrlAtlantic + 'deposit/status', body, {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });
            statusJson = response.data;
        }
        if (statusJson.data && statusJson.data.status === "success") {
            addSaldoAtlantic(userId, depositObj.amount);
            const sessions = readDepositSessions();
            delete sessions[userId];
            writeDepositSessions(sessions);
            return {
                status: true,
                message: "✅ *Topup Berhasil!*\n\nSaldo kamu sudah bertambah. 🎉"
            };
        } else {
            return {
                status: false,
                message: "❌ *Topup Belum Berhasil!*\n\nKetik `.canceltopup` untuk membatalkan, atau `.confirmtopup` lagi jika sudah membayar."
            };
        }
    } catch (error) {
        return {
            status: false,
            message: "⚠️ *Terjadi kesalahan saat konfirmasi topup.*\n\nSilakan coba lagi nanti."
        };
    }
}

module.exports = {
    cancelAtlanticDeposit,
    topupAtlantic,
    clearExpiredAtlanticDeposit,
    confirmTopupAtlantic
};
