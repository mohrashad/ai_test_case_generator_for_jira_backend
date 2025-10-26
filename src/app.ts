import express from 'express';
import session from 'express-session';
import passport from 'passport';
import  OAuth2Strategy = require("passport-oauth2")
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import cors from 'cors';
import routes from './routes';

dotenv.config();


const app = express();
app.use(cors({ origin: 'http://localhost:4173', credentials: true }));
app.use(express.json());
app.use(session({ secret: process.env.SESSION_SECRET!, resave: false, saveUninitialized: false }));
app.use(passport.initialize());
app.use(passport.session());
app.use(express.static(path.join(__dirname, '../../frontend/dist')));

passport.use('jira', new OAuth2Strategy({
  authorizationURL: 'https://auth.atlassian.com/authorize',
  tokenURL: 'https://auth.atlassian.com/oauth/token',
  clientID: process.env.JIRA_CLIENT_ID!,
  clientSecret: process.env.JIRA_CLIENT_SECRET!,
  callbackURL: process.env.JIRA_CALLBACK_URL!,
  scope: [
    'read:jira-work',
    'read:jira-user',
    'read:user:jira',
    'read:dashboard:jira',
    'read:board-scope:jira-software',
    'read:project:jira',
    'read:dashboard:jira',
    'read:board-scope:jira-software',
    'read:project:jira',
    'read:issue-details:jira',
    'read:sprint:jira-software',
    'read:jql:jira',
    'validate:jql:jira',
    'read:field.default-value:jira',
    'read:field.option:jira',
    'read:field:jira',
    'read:group:jira',
    'read:dashboard.property:jira',
    'read:filter:jira',
    'read:issue:jira',
    'read:issue:jira-software',
    'read:audit-log:jira',
    'read:avatar:jira',
    'read:field-configuration:jira',
    'read:issue-meta:jira'
  ],
}, async (accessToken: string, refreshToken: string, params: any, profile: any, done: Function) => {
  const resources = await axios.get('https://api.atlassian.com/oauth/token/accessible-resources', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const cloudId = resources.data[0].id;
  done(null, { accessToken, refreshToken, cloudId });
}));

passport.serializeUser((user: any, done) => done(null, user));
passport.deserializeUser((user: any, done) => done(null, user));

app.use('/api', routes);

app.listen(process.env.SERVER_PORT, () => console.log('Server running on port 3000'));