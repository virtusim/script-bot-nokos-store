# VirtuSIM WhatsApp Bot

A WhatsApp bot for VirtuSIM virtual number services, built with Node.js 

## Requirements

- Node.js v20.x (recommended)
- npm (Node Package Manager)

## Installation

**Install dependencies**
```sh
npm install
```
OR
   ```sh
   yarn install
   ```
## Running the Bot

   ```sh
   npm start
   ```
OR
   ```sh
   yarn start
   ```


## Configuration

1. **API Key Setup**
   - Open `config/setting.json` and set your API key:
     ```json
     {
        "apikey": "YOUR_API_KEY",
        "apikeyAtlantic": "YOUR_API_KEY_ATLANTIC",
        "baseUrl": "https://virtusim.com/api/v2",
        "baseUrlAtlantic": "https://atlantich2h.com/",
        "fee_topup": "YOUR_FEE_TOPUP",
        "owner_phone_number": "YOUR_OWNER_PHONE_NUMBER",
     }
     ```


## Running the Bot

Start the bot with:
```sh
npm start
```

## Usage

- Interact with the bot on WhatsApp using commands like:
  - `.menu` — Show main menu
  - `.start` — Introduction
  - `.topup [amount]` — Top up your balance
  - `.profile` — Show your account profile

## Features

- Order virtual numbers for various services
- Top up balance
- Customer service contact


## License - VIRTUSIM

