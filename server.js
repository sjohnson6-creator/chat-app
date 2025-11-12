const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require ('fs'); //added

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Session configuration
app.use(session({
    secret: 'your-secret-key-change-this',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }
}));

// Simple user storage
const users = {
    'john': 'wrwer',
    'melvin': 'werew',
    'max': 'fgdfd',
    'nikhil': 'dgfd',
    'quentin': 'vcbc',
    'ricardo': 'cvbvc',
    'sarah': 'sdfds',
    'emmett': 'ouioi',
    'ahren': 'fsfds',
    'jackson': 'dfgfd',
    'ryan': 'zxczx',
    'prof': 'abc11'
};

//added
const MESSAGE_FILE = path.join(__dirname, 'messages.json');


//added:load chat messages from disk if they exist
let chatMessages = []

try {
    if (fs.existsSync(MESSAGE_FILE)) {
        const data = fs.readFileSync(MESSAGE_FILE, 'utf8');
        chatMessages = data ? JSON.parse(data) : [];
    } else {
        fs.writeFileSync(MESSAGE_FILE, JSON.stringify([]));
    }
} catch (err) {
    console.error('Error loading messages.json:', err);
    chatMessages = [];
}

let userMessageCounts = {};  // keeps track of how many messages each user has sent

// Rebuild message counts from existing messages
chatMessages.forEach(msg => {
// Update user message count
if (!userMessageCounts[msg.username]) {
    userMessageCounts[msg.username] = 0;
}
userMessageCounts[msg.username]++;

});


// Store chat messages and SSE clients
//let chatMessages = [];  // Keeps all the messages
let clients = [];       // Keep all clients currently logged in


// Helper: broadcast message to all connected clients
function broadcastMessage(message) {
    clients.forEach(client => {
        client.res.write(`data: ${JSON.stringify(message)}\n\n`);
    });
}

// Routes
//serve chat or login page
app.get('/', (req, res) => {
    if (req.session.username) {
        res.sendFile(path.join(__dirname, 'public', 'chat.html'));
    } else {
        res.sendFile(path.join(__dirname, 'public', 'login.html'));
    }
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    
    if (users[username] && users[username] === password) {
        req.session.username = username;
        
        // Send user's message count
        const messageCount = userMessageCounts[username] || 0;
        res.json({ success: true, messageCount: userMessageCounts[username] || 0 });
    } else {
        res.json({ success: false, message: 'Invalid credentials' });
    }
});

//logout
app.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

//check authetication
app.get('/check-auth', (req, res) => {
    res.json({ 
        authenticated: !!req.session.username,
        username: req.session.username 
    });
});

// Get all messages
//resond with all messages in JSON format
app.get('/messages', (req, res) => {
    if (!req.session.username) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // ===> Respond with all messages in chatMessages in jSON format
    res.json(chatMessages);
});

// Post a new message
// Post a new message
app.post('/messages', (req, res) => {
    if (!req.session.username) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    // Create new message object
    const { text } = req.body;
    const message = {
        username: req.session.username,
        text,
        timestamp: new Date().toISOString()
    };

    // Save to memory
    chatMessages.push(message);

    // Write to disk for persistence
    fs.writeFileSync(MESSAGE_FILE, JSON.stringify(chatMessages, null, 2));

    // Update user message count
    if (!userMessageCounts[req.session.username]) {
        userMessageCounts[req.session.username] = 0;
    }
    userMessageCounts[req.session.username]++;

    // Broadcast to all connected clients
    clients.forEach(client => {
        client.res.write(`data: ${JSON.stringify(message)}\n\n`);
    });

    res.json({ success: true });
});


// Server-Sent Events endpoint for real-time updates
app.get('/events', (req, res) => {
    if (!req.session.username) {
        return res.status(401).end();
    }
    
    // ===> PUSH new client who has joined to clients
    //add: register this client
    const clientId = Date.now();
    const newClient = {
        id: clientId,
        username: req.session.username,
        res
    };

    res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
    });
    res.flushHeaders();

    clients.push(newClient);


    // Send a comment to keep connection alive
    const keepAlive = setInterval(() => {
        res.write(':keep-alive\n\n');
    }, 30000);
    
    // Remove client on disconnect
    req.on('close', () => {
        clearInterval(keepAlive);
        clients = clients.filter(client => client.id !== clientId);
    });
});
// ===> Endpoint for user statistics (message counts)
//added

// Endpoint to get all users' message counts
app.get('/stats', (req, res) => {
    if (!req.session.username) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    // Send all users' message counts
    res.json(userMessageCounts);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});