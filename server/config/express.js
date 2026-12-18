/**
 * @file
 * The application's middleware configuration.
 * @todo - this could probably be separated by functionality.
 */

const express = require('express');
const session = require('express-session');

const SQLiteStore = require('@third-culture-software/express-sqlite')(session);

const morgan = require('morgan');
const helmet = require('helmet');

const debug = require('debug')('bhima:app');
const debugHTTP = require('debug')('bhima:http');
const access = require('./access');
const interceptors = require('./interceptors');
const uploads = require('../lib/uploader');

// accept generic express instances (initialised in app.js)
exports.configure = function configure(app) {
  // TODO - things don't work well yet.
// const isProduction = (process.env.NODE_ENV === 'production');
  const isProduction = false;

  debug('configuring middleware.');

  // helmet guards
  app.use(helmet({
    contentSecurityPolicy : {
      useDefaults : false,
      directives : {
        defaultSrc : ['\'self\'', '\'unsafe-inline\'', 'blob:'],
        scriptSrc: ['\'self\'', '\'unsafe-inline\'', '\'unsafe-eval\'',  'blob:'],
        connectSrc: ['\'self\'', 'data:'],
        fontSrc : ['\'self\'', 'https://fonts.gstatic.com'],
        imgSrc : ['\'self\'', 'blob:', 'data:'],
      },
    },
  }));

  app.use(express.json({ limit : '8mb' }));
  app.use(express.urlencoded({ extended : false }));

  // this will disable the session from expiring on the server
  // during development
  const disableTTL = !isProduction;

  // stores session in a file store so that server restarts do not interrupt
  // client sessions.
  const sess = {
    store : new SQLiteStore({ disableTTL, db : process.env.SQLITE_DB_FILE }),
    secret            : process.env.SESS_SECRET,
    resave            : false,
    saveUninitialized : false,
    unset             : 'destroy',
    cookie            : { httpOnly : true },
    retries           : 20,
  };

  // indicate that we are running behind a trust proxy and should use a secure cookie
  if (isProduction) {
    app.set('trust proxy', true);
    sess.cookie.secure = true;
  }

  // bind the session to the middleware
  app.use(session(sess));

  /**
   * @param res
   * @param path
   * @function overrideIndexCacheHeaders
   * @description
   * Prevents the browser from caching index.html so that we don't have to tell our clients
   * to clear their cache every system upgrade. All other pages can be cached as normal.
   */
  function overrideIndexCacheHeaders(res, path) {
    const isIndexPage = path.includes('client/index.html');
    if (isIndexPage) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }

  app.use(express.static('client/', { setHeaders : overrideIndexCacheHeaders }));

  // manage user access( by session or token)
  access(app);

  app.use('/uploads', express.static(uploads.directory));

  // provide a stream for morgan to write to
  const stream = {
    write : message => debugHTTP(message.trim()),
  };

  // http logger setup
  // options: combined | common | dev | short | tiny
  app.use(morgan('short', { stream }));
};

// configures error handlers
exports.errorHandling = function errorHandling(app) {
  app.use(interceptors.handler);
};
