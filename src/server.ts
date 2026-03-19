import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT || '8404', 10);
const TWITTER_BEARER = process.env.TWITTER_BEARER_TOKEN || '';

interface Tweet { id: string; timestamp: string; content: string; status: 'draft'|'posted'|'failed'; }
const tweetLog: Tweet[] = [];

app.get('/health', (_req, res) => res.json({ status: 'alive', service: 'phantom-herald', uptime: process.uptime() }));

app.post('/herald/draft', (req, res) => {
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'content required' });
  if (content.length > 280) return res.status(400).json({ error: 'too long' });
  const tweet: Tweet = { id: Date.now().toString(36), timestamp: new Date().toISOString(), content, status: 'draft' };
  tweetLog.push(tweet);
  res.json({ status: 'drafted', tweet });
});

app.post('/herald/post', async (req, res) => {
  const { id } = req.body;
  const tweet = tweetLog.find(t => t.id === id);
  if (!tweet) return res.status(404).json({ error: 'tweet not found' });
  if (!TWITTER_BEARER) { tweet.status = 'failed'; return res.json({ status: 'no_token', tweet }); }
  try {
    const r = await fetch('https://api.twitter.com/2/tweets', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${TWITTER_BEARER}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: tweet.content })
    });
    tweet.status = r.ok ? 'posted' : 'failed';
    res.json({ status: tweet.status, tweet });
  } catch { tweet.status = 'failed'; res.json({ status: 'failed', tweet }); }
});

app.get('/herald/queue', (_req, res) => res.json(tweetLog.filter(t => t.status === 'draft')));
app.get('/herald/log', (_req, res) => res.json(tweetLog.slice(-50).reverse()));
app.get('/herald/stats', (_req, res) => {
  const posted = tweetLog.filter(t => t.status === 'posted').length;
  const drafts = tweetLog.filter(t => t.status === 'draft').length;
  res.json({ totalTweets: tweetLog.length, posted, drafts, uptime: process.uptime() });
});

app.listen(PORT, '0.0.0.0', () => console.log(`phantom-herald live on 0.0.0.0:${PORT}`));
