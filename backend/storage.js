// Data Storage & Player Profile Persistence Layer

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

const INITIAL_DB = {
    profile: {
        id: 'user_royal_001',
        name: 'استاد پارسی (Persian Master)',
        title: 'شاگرد زرگر (Goldsmith Apprentice)',
        level: 1,
        xp: 150,
        coins: 500,
        stars: 12,
        highestLevel: 4,
        boosters: {
            undo: 15,
            addBolt: 3,
            hint: 5
        },
        cosmetics: {
            activeNutSkin: 'MINAKARI',
            activeBoltSkin: 'BRASS_ROSETTE',
            activeBackdrop: 'PALACE_EVENING',
            unlockedNutSkins: ['STANDARD', 'MINAKARI'],
            unlockedBoltSkins: ['STEEL_CLEAN', 'BRASS_ROSETTE'],
            unlockedBackdrops: ['PALACE_EVENING']
        },
        stats: {
            levelsCompleted: 3,
            totalMoves: 48,
            flawlessLevels: 2,
            dailyChallengesCompleted: 1
        }
    },
    leaderboard: [
        { rank: 1, name: 'شاهین اصفهانی', stars: 128, level: 42, title: 'معمار سلطنتی' },
        { rank: 2, name: 'نگین شیرازی', stars: 114, level: 38, title: 'استاد میناکار' },
        { rank: 3, name: 'آرش کیانی', stars: 95, level: 32, title: 'استاد قلم‌زنی' },
        { rank: 4, name: 'استاد پارسی (شما)', stars: 12, level: 4, title: 'شاگرد زرگر' },
        { rank: 5, name: 'سهراب دمشقی', stars: 10, level: 3, title: 'شاگرد بازار' }
    ],
    shopItems: [
        {
            id: 'MINAKARI',
            type: 'nutSkin',
            nameFa: 'پوشش میناکاری اصفهان',
            nameEn: 'Isfahan Minakari Enamel',
            price: 0,
            unlocked: true,
            descFa: 'لعاب فیروزه‌ای و نقوش اسلیمی زرکوب'
        },
        {
            id: 'FIRUZEH_KOOBI',
            type: 'nutSkin',
            nameFa: 'پوشش فیروزه‌کوبی نیشابور',
            nameEn: 'Nishapur Turquoise Inlay',
            price: 600,
            unlocked: false,
            descFa: 'تکه‌های تراش‌خورده فیروزه بر پایه مس جلا داده شده'
        },
        {
            id: 'KHATAM',
            type: 'nutSkin',
            nameFa: 'پوشش خاتم‌کاری شاهی',
            nameEn: 'Royal Khatam Marquetry',
            price: 1200,
            unlocked: false,
            descFa: 'هندسه‌های طلایی و چوب آبنوس کهن'
        },
        {
            id: 'DAMASCUS_STEEL',
            type: 'boltSkin',
            nameFa: 'میله‌های فولاد دمشقی',
            nameEn: 'Damascus Steel Rods',
            price: 450,
            unlocked: false,
            descFa: 'فولاد مواج پرپیچ و تاب دمشقی'
        },
        {
            id: 'ORSI_NIGHT',
            type: 'backdrop',
            nameFa: 'تالار ارسی در شب مهتابی',
            nameEn: 'Moonlit Orsi Palace',
            price: 800,
            unlocked: false,
            descFa: 'پرتوهای سیمین ماه در مقرنس‌های قصر'
        }
    ]
};

class StorageEngine {
    constructor() {
        this.data = this.load();
    }

    load() {
        try {
            if (fs.existsSync(DB_PATH)) {
                const raw = fs.readFileSync(DB_PATH, 'utf8');
                return JSON.parse(raw);
            }
        } catch (e) {
            console.error('Failed reading DB, creating default:', e.message);
        }
        this.saveData(INITIAL_DB);
        return JSON.parse(JSON.stringify(INITIAL_DB));
    }

    saveData(data) {
        try {
            const dir = path.dirname(DB_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(DB_PATH, JSON.stringify(data || this.data, null, 2), 'utf8');
        } catch (e) {
            console.error('Failed saving DB:', e.message);
        }
    }

    getProfile() {
        return this.data.profile;
    }

    updateProfile(updates) {
        this.data.profile = { ...this.data.profile, ...updates };

        if (updates.name && this.data.leaderboard) {
            const userRank = this.data.leaderboard.find(l => l.rank === 4 || (l.name && l.name.includes('(شما)')));
            if (userRank) {
                userRank.name = `${updates.name} (شما)`;
            }
        }

        if (updates.highestLevel && this.data.leaderboard) {
            const userRank = this.data.leaderboard.find(l => l.rank === 4 || (l.name && l.name.includes('(شما)')));
            if (userRank) {
                userRank.level = Math.max(userRank.level || 1, updates.highestLevel);
            }
        }

        this.saveData();
        return this.data.profile;
    }

    addCoins(amount) {
        this.data.profile.coins = Math.max(0, (this.data.profile.coins || 0) + amount);
        this.saveData();
        return this.data.profile.coins;
    }

    addXP(amount) {
        this.data.profile.xp = (this.data.profile.xp || 0) + amount;
        // Level up formula: Level = Math.floor(sqrt(xp / 100)) + 1
        const newLevel = Math.floor(Math.sqrt(this.data.profile.xp / 100)) + 1;
        this.data.profile.level = newLevel;

        const titles = [
            'شاگرد بازار (Bazaar Apprentice)',
            'شاگرد زرگر (Goldsmith Apprentice)',
            'صنعت‌گر ماهر (Craftsman)',
            'استاد قلم‌زنی (Etching Master)',
            'استاد میناکار (Minakari Master)',
            'معمار سلطنتی (Royal Architect)'
        ];
        const titleIdx = Math.min(titles.length - 1, newLevel - 1);
        this.data.profile.title = titles[titleIdx];

        this.saveData();
        return { xp: this.data.profile.xp, level: newLevel, title: this.data.profile.title };
    }

    useBooster(boosterType) {
        if (!this.data.profile.boosters[boosterType] || this.data.profile.boosters[boosterType] <= 0) {
            return false;
        }
        this.data.profile.boosters[boosterType]--;
        this.saveData();
        return true;
    }

    getLeaderboard() {
        return this.data.leaderboard;
    }

    getShopItems() {
        return this.data.shopItems;
    }

    buyItem(itemId) {
        const item = this.data.shopItems.find(i => i.id === itemId);
        if (!item) return { success: false, reason: 'Item not found' };
        if (item.unlocked) return { success: false, reason: 'Already unlocked' };

        if (this.data.profile.coins < item.price) {
            return { success: false, reason: 'Not enough coins' };
        }

        this.data.profile.coins -= item.price;
        item.unlocked = true;

        if (item.type === 'nutSkin') {
            this.data.profile.cosmetics.unlockedNutSkins.push(item.id);
            this.data.profile.cosmetics.activeNutSkin = item.id;
        } else if (item.type === 'boltSkin') {
            this.data.profile.cosmetics.unlockedBoltSkins.push(item.id);
            this.data.profile.cosmetics.activeBoltSkin = item.id;
        } else if (item.type === 'backdrop') {
            this.data.profile.cosmetics.unlockedBackdrops.push(item.id);
            this.data.profile.cosmetics.activeBackdrop = item.id;
        }

        this.saveData();
        return { success: true, profile: this.data.profile, item };
    }
}

module.exports = new StorageEngine();
