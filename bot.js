const { Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder } = require('discord.js');
const https = require('https');

// Create a new Discord client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});

// Store bot configuration
const config = {
    prefix: '!t',
    defaultTargetLang: 'en',
    maxMessageLength: 2000,
};

// Language codes mapping for common languages
const languages = {
    'en': 'English',
    'es': 'Spanish',
    'fr': 'French',
    'de': 'German',
    'it': 'Italian',
    'pt': 'Portuguese',
    'ru': 'Russian',
    'ja': 'Japanese',
    'ko': 'Korean',
    'zh': 'Chinese',
    'ar': 'Arabic',
    'hi': 'Hindi',
    'nl': 'Dutch',
    'pl': 'Polish',
    'tr': 'Turkish',
    'sv': 'Swedish',
    'no': 'Norwegian',
    'da': 'Danish',
    'fi': 'Finnish',
    'el': 'Greek',
    'he': 'Hebrew',
    'th': 'Thai',
    'vi': 'Vietnamese',
    'id': 'Indonesian',
    'ms': 'Malay',
    'tl': 'Filipino',
    'uk': 'Ukrainian',
    'cs': 'Czech',
    'sk': 'Slovak',
    'hu': 'Hungarian',
    'ro': 'Romanian',
    'bg': 'Bulgarian',
    'hr': 'Croatian',
    'sr': 'Serbian',
    'sl': 'Slovenian',
    'et': 'Estonian',
    'lv': 'Latvian',
    'lt': 'Lithuanian'
};

// Free translation function using Google Translate API (unofficial)
async function translateText(text, targetLang, sourceLang = 'auto') {
    return new Promise((resolve, reject) => {
        const encodedText = encodeURIComponent(text);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodedText}`;
        
        https.get(url, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    const translatedText = parsed[0].map(item => item[0]).join('');
                    const detectedLang = parsed[2] || sourceLang;
                    
                    resolve({
                        translatedText: translatedText,
                        detectedLanguage: detectedLang,
                        targetLanguage: targetLang
                    });
                } catch (error) {
                    reject(new Error('Translation failed: Invalid response'));
                }
            });
        }).on('error', (error) => {
            reject(new Error(`Translation failed: ${error.message}`));
        });
    });
}

// Create embed for translation result
function createTranslationEmbed(originalText, translatedText, sourceLang, targetLang, author) {
    const sourceLanguage = languages[sourceLang] || sourceLang.toUpperCase();
    const targetLanguage = languages[targetLang] || targetLang.toUpperCase();
    
    const embed = new EmbedBuilder()
        .setColor('#4285f4')
        .setTitle('🌐 Translation')
        .addFields(
            {
                name: `📝 Original (${sourceLanguage})`,
                value: originalText.length > 1024 ? originalText.substring(0, 1021) + '...' : originalText,
                inline: false
            },
            {
                name: `🔄 Translation (${targetLanguage})`,
                value: translatedText.length > 1024 ? translatedText.substring(0, 1021) + '...' : translatedText,
                inline: false
            }
        )
        .setFooter({ 
            text: `Requested by ${author.username}`,
            iconURL: author.displayAvatarURL()
        })
        .setTimestamp();
    
    return embed;
}

// Store auto-translate settings per channel
const autoTranslateChannels = new Set();

// Bot ready event
client.once('ready', () => {
    console.log(`🤖 ${client.user.tag} is online!`);
    console.log(`📊 Serving ${client.guilds.cache.size} servers`);
    
    // Set bot activity
    client.user.setActivity('!t help | Auto-translating messages', { type: 'WATCHING' });
});

// Message event handler
client.on('messageCreate', async (message) => {
    // Ignore bot messages
    if (message.author.bot) return;
    
    // Handle commands first
    if (message.content.startsWith(config.prefix)) {
        await handleBotCommands(message);
        return;
    }
    
    // Auto-translate non-English messages if enabled for this channel
    if (autoTranslateChannels.has(message.channel.id)) {
        await handleAutoTranslate(message);
    }
});

// Handle bot commands
async function handleBotCommands(message) {
    
    const args = message.content.slice(config.prefix.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();
    
    try {
        switch (command) {
            case 'help':
                await handleHelpCommand(message);
                break;
                
            case 'langs':
            case 'languages':
                await handleLanguagesCommand(message);
                break;
                
            case 'auto':
                await handleManualAutoTranslate(message, args);
                break;
                
            case 'autotranslate':
                await handleAutoTranslateToggle(message, args);
                break;
                
            default:
                await handleTranslateCommand(message, command, args);
                break;
        }
    } catch (error) {
        console.error('Command error:', error);
        await message.reply('❌ An error occurred while processing your request. Please try again.');
    }
}

// Detect if text is likely English
function isLikelyEnglish(text) {
    // Remove URLs, mentions, and other Discord formatting
    const cleanText = text
        .replace(/<@!?\d+>/g, '') // Remove mentions
        .replace(/<#\d+>/g, '') // Remove channel references
        .replace(/<:\w+:\d+>/g, '') // Remove custom emojis
        .replace(/https?:\/\/\S+/g, '') // Remove URLs
        .replace(/[^\w\s]/g, ' ') // Remove special characters
        .trim();
    
    // Skip very short messages or messages with mostly numbers/symbols
    if (cleanText.length < 10) return true;
    
    // Common English words
    const englishWords = [
        'the', 'and', 'you', 'that', 'was', 'for', 'are', 'with', 'his', 'they',
        'this', 'have', 'from', 'not', 'word', 'but', 'what', 'some', 'her', 'would',
        'make', 'like', 'into', 'him', 'has', 'two', 'more', 'very', 'after', 'words',
        'just', 'where', 'most', 'know', 'get', 'through', 'back', 'much', 'before',
        'good', 'new', 'write', 'our', 'used', 'many', 'your', 'way', 'about', 'how',
        'said', 'each', 'which', 'their', 'time', 'will', 'these', 'she', 'may', 'use'
    ];
    
    const words = cleanText.toLowerCase().split(/\s+/);
    const englishWordCount = words.filter(word => englishWords.includes(word)).length;
    const englishRatio = englishWordCount / words.length;
    
    // If more than 30% of words are common English words, consider it English
    return englishRatio > 0.3;
}

// Auto-translate non-English messages
async function handleAutoTranslate(message) {
    const text = message.content.trim();
    
    // Skip empty messages, commands, or very short messages
    if (!text || text.startsWith('!') || text.length < 5) return;
    
    // Skip if message is likely already in English
    if (isLikelyEnglish(text)) return;
    
    try {
        // Detect language and translate to English
        const result = await translateText(text, 'en');
        
        // Skip if the translation is very similar to original (already in English)
        const similarity = calculateSimilarity(text.toLowerCase(), result.translatedText.toLowerCase());
        if (similarity > 0.8) return;
        
        // Skip if detected language is already English
        if (result.detectedLanguage === 'en') return;
        
        const embed = new EmbedBuilder()
            .setColor('#4285f4')
            .setTitle('🔄 Auto-Translation')
            .addFields(
                {
                    name: `📝 Original (${languages[result.detectedLanguage] || result.detectedLanguage.toUpperCase()})`,
                    value: text.length > 1024 ? text.substring(0, 1021) + '...' : text,
                    inline: false
                },
                {
                    name: '🔄 English Translation',
                    value: result.translatedText.length > 1024 ? result.translatedText.substring(0, 1021) + '...' : result.translatedText,
                    inline: false
                }
            )
            .setFooter({ 
                text: `Auto-translated from ${message.author.username}'s message`,
                iconURL: message.author.displayAvatarURL()
            })
            .setTimestamp();
        
        await message.channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('Auto-translation error:', error);
        // Silently fail for auto-translations to avoid spam
    }
}

// Calculate text similarity (simple implementation)
function calculateSimilarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 1.0;
    
    const editDistance = levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
}

// Simple Levenshtein distance calculation
function levenshteinDistance(str1, str2) {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
        matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
        matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
        for (let j = 1; j <= str1.length; j++) {
            if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j] + 1
                );
            }
        }
    }
    
    return matrix[str2.length][str1.length];
}

// Toggle auto-translate for current channel
async function handleAutoTranslateToggle(message, args) {
    // Check if user has permission to manage channels
    if (!message.member.permissions.has('MANAGE_CHANNELS')) {
        return await message.reply('❌ You need "Manage Channels" permission to toggle auto-translation.');
    }
    
    const channelId = message.channel.id;
    const action = args[0]?.toLowerCase();
    
    if (action === 'on' || action === 'enable') {
        autoTranslateChannels.add(channelId);
        await message.reply('✅ Auto-translation enabled for this channel! Non-English messages will be automatically translated to English.');
    } else if (action === 'off' || action === 'disable') {
        autoTranslateChannels.delete(channelId);
        await message.reply('❌ Auto-translation disabled for this channel.');
    } else {
        const isEnabled = autoTranslateChannels.has(channelId);
        await message.reply(`🔄 Auto-translation is currently **${isEnabled ? 'enabled' : 'disabled'}** for this channel.\n\nUsage:\n\`!t autotranslate on\` - Enable auto-translation\n\`!t autotranslate off\` - Disable auto-translation`);
    }
}
// Help command
async function handleHelpCommand(message) {
    const helpEmbed = new EmbedBuilder()
        .setColor('#4285f4')
        .setTitle('🌐 Translation Bot Help')
        .setDescription('Translate messages between different languages!')
        .addFields(
            {
                name: '📝 Basic Usage',
                value: `\`${config.prefix} <language> <text>\`\nExample: \`${config.prefix} es Hello world\``,
                inline: false
            },
            {
                name: '🔄 Auto-detect Language',
                value: `\`${config.prefix} auto <target_lang> <text>\`\nExample: \`${config.prefix} auto en Hola mundo\``,
                inline: false
            },
            {
                name: '🤖 Auto-Translation',
                value: `\`${config.prefix} autotranslate on/off\`\nAutomatically translate non-English messages\n*Requires Manage Channels permission*`,
                inline: false
            },
            {
                name: '📋 Other Commands',
                value: [
                    `\`${config.prefix} help\` - Show this help message`,
                    `\`${config.prefix} langs\` - List available languages`,
                ].join('\n'),
                inline: false
            },
            {
                name: '🌍 Popular Language Codes',
                value: [
                    '`en` - English', '`es` - Spanish', '`fr` - French',
                    '`de` - German', '`it` - Italian', '`pt` - Portuguese',
                    '`ru` - Russian', '`ja` - Japanese', '`ko` - Korean',
                    '`zh` - Chinese', '`ar` - Arabic', '`hi` - Hindi'
                ].join(', '),
                inline: false
            }
        )
        .setFooter({ text: 'Free translation powered by Google Translate' })
        .setTimestamp();
    
    await message.reply({ embeds: [helpEmbed] });
}

// Languages command
async function handleLanguagesCommand(message) {
    const langList = Object.entries(languages)
        .map(([code, name]) => `\`${code}\` - ${name}`)
        .join('\n');
    
    const chunks = [];
    const lines = langList.split('\n');
    let currentChunk = '';
    
    for (const line of lines) {
        if ((currentChunk + line + '\n').length > 1024) {
            chunks.push(currentChunk);
            currentChunk = line + '\n';
        } else {
            currentChunk += line + '\n';
        }
    }
    if (currentChunk) chunks.push(currentChunk);
    
    const embed = new EmbedBuilder()
        .setColor('#4285f4')
        .setTitle('🌍 Available Languages')
        .setDescription('Here are all supported language codes:')
        .setFooter({ text: `Total: ${Object.keys(languages).length} languages supported` });
    
    chunks.forEach((chunk, index) => {
        embed.addFields({
            name: index === 0 ? 'Language Codes' : '\u200b',
            value: chunk,
            inline: true
        });
    });
    
    await message.reply({ embeds: [embed] });
}

// Manual auto translate command
async function handleManualAutoTranslate(message, args) {
    if (args.length < 2) {
        return await message.reply('❌ Usage: `!t auto <target_language> <text to translate>`');
    }
    
    const targetLang = args[0].toLowerCase();
    const textToTranslate = args.slice(1).join(' ');
    
    if (!languages[targetLang]) {
        return await message.reply(`❌ Unsupported language code: \`${targetLang}\`. Use \`${config.prefix} langs\` to see available languages.`);
    }
    
    if (textToTranslate.length > config.maxMessageLength) {
        return await message.reply(`❌ Text is too long. Maximum length: ${config.maxMessageLength} characters.`);
    }
    
    const loadingMessage = await message.reply('🔄 Translating...');
    
    try {
        const result = await translateText(textToTranslate, targetLang);
        const embed = createTranslationEmbed(
            textToTranslate,
            result.translatedText,
            result.detectedLanguage,
            targetLang,
            message.author
        );
        
        await loadingMessage.edit({ content: '', embeds: [embed] });
    } catch (error) {
        console.error('Translation error:', error);
        await loadingMessage.edit('❌ Translation failed. Please try again.');
    }
}

// Regular translate command
async function handleTranslateCommand(message, targetLang, args) {
    if (args.length === 0) {
        return await message.reply(`❌ Usage: \`${config.prefix} <language> <text to translate>\`\nExample: \`${config.prefix} es Hello world\``);
    }
    
    if (!languages[targetLang]) {
        return await message.reply(`❌ Unsupported language code: \`${targetLang}\`. Use \`${config.prefix} langs\` to see available languages.`);
    }
    
    const textToTranslate = args.join(' ');
    
    if (textToTranslate.length > config.maxMessageLength) {
        return await message.reply(`❌ Text is too long. Maximum length: ${config.maxMessageLength} characters.`);
    }
    
    const loadingMessage = await message.reply('🔄 Translating...');
    
    try {
        const result = await translateText(textToTranslate, targetLang);
        const embed = createTranslationEmbed(
            textToTranslate,
            result.translatedText,
            result.detectedLanguage,
            targetLang,
            message.author
        );
        
        await loadingMessage.edit({ content: '', embeds: [embed] });
    } catch (error) {
        console.error('Translation error:', error);
        await loadingMessage.edit('❌ Translation failed. Please try again.');
    }
}

// Error handling
client.on('error', console.error);

// Login with bot token
client.login(process.env.DISCORD_TOKEN);