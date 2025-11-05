---

# 🤖 Mahiron

A Discord bot built with **Node.js**, featuring a **temporary VIP system** and **Firebase integration**.
Originally created for the *Insomnia* Discord server — now open source and available for everyone!

---

## ⚙️ Requirements

* **Node.js 16+**
* **NPM** (Node Package Manager)
* A [**Firebase**](https://firebase.google.com/) account
* A [**Discord Application**](https://discord.com/developers/applications)

---

## 📋 Features

✅ Temporary VIP system
✅ Two VIP levels — `VIP1` and `VIP2`
✅ Automatic logging for VIP addition and removal
✅ Expiration checking every minute
✅ Mention-based command system
✅ Real-time Firebase integration
✅ Fully customizable configuration

---

## 🚀 Installation

1. **Clone the repository:**

   ```bash
   git clone https://github.com/Leonardo-ST/Mahiron.git
   cd Mahiron
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Configure the environment:**

   * Copy `.env.example` → `.env`
   * Fill in your Discord and Firebase credentials

---

## ⚡ Configuration

### 🔹 Discord Bot Setup

1. Create an app at [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a bot and copy its token
3. Add the token to `.env`
4. Enable the following intents:

   * Message Content
   * Server Members
   * Presence

### 🔹 Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project
3. Enable **Realtime Database**
4. Copy your Firebase config values into `.env`

---

### 🧩 Environment Variables

```env
DISCORD_TOKEN=your_bot_token
VIPS_CHANNEL_ID=logs_channel_id

# Firebase Config
API_KEY=your_api_key
DATABASE_URL=your_database_url
AUTH_DOMAIN=your_auth_domain
PROJECT_ID=your_project_id
STORAGE_BUCKET=your_storage_bucket
MESSAGING_SENDER_ID=your_sender_id
APP_ID=your_app_id
MEASUREMENT_ID=your_measurement_id
```

---

## 📜 Commands

### 🏅 VIP Management

| Command                      | Description                   |
| ---------------------------- | ----------------------------- |
| `@bot darvip @user vip1 30d` | Give **VIP1** for 30 days     |
| `@bot darvip @user vip2 7d`  | Give **VIP2** for 7 days      |
| `@bot viptime`               | Check your remaining VIP time |
| `@bot viptime @user`         | Check another user's VIP time |

### ⏱️ Time Formats

| Format          | Meaning |
| --------------- | ------- |
| `1h`            | 1 hour  |
| `1d`            | 1 day   |
| `7d`            | 7 days  |
| `30d`           | 30 days |
| **Max:** `365d` |         |

---

## 🧠 File Structure

```
Mahiron/
├── commands/          # Bot commands
├── database/          # Firebase setup
├── events/            # Discord event listeners
├── handlers/          # Command & event loaders
├── .env               # Environment variables
├── bot.js             # Main bot file
└── package.json       # Dependencies and metadata
```

---

## 📝 Logs

Mahiron automatically logs:

* VIP additions and expirations
* Firebase connection status
* Command usage
* Errors and exceptions

---

## ⚠️ Notes & Permissions

* Required Discord bot permissions:

  * Manage Roles
  * Read/Send Messages
  * View Channels
* VIP roles **must be below** the bot’s highest role
* The log channel must allow the bot to send messages
* Keep your `.env` **private**
* Check Firebase **security rules**

---

## 🎨 Customization

You can edit:

* VIP role IDs
* Log channel messages
* Command triggers or prefixes
* VIP duration limits
* Console message styles

---

## 🔒 Security

* Role hierarchy verification
* Firebase rules enforcement
* Command-level permissions
* Centralized error handling
* Sensitive data in `.env`

---

## 🤝 Contributing

1. Fork this repo
2. Create a new branch

   ```bash
   git checkout -b feature/AmazingFeature
   ```
3. Commit changes

   ```bash
   git commit -m "Add some AmazingFeature"
   ```
4. Push and open a Pull Request

---

## 💝 Credits

Developed for the *Insomnia* Discord community.
Now open source for everyone to use, modify, and improve!

---

## 📄 License

Licensed under the **ISC License** — see [`LICENSE`](./LICENSE).

---

## 📞 Support

* Open an **issue** on GitHub
* Join our **Discord server** *(link here)*
* Check the **documentation**

---

### ✨ “Mahiron may be small, but she works hard — even at 3AM.”

---
