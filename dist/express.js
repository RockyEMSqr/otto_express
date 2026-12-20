"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.oexpress = void 0;
const express_1 = __importDefault(require("express"));
const path = __importStar(require("path"));
const http = __importStar(require("http"));
/**
 * Resolve the optional integration only when SQLite is selected.
 * Keep initialization/native binding errors intact rather than misreporting them
 * as a missing optional package.
 */
function createSQLiteSessionStore(session, cwd) {
    let modulePath;
    try {
        modulePath = require.resolve('connect-sqlite3');
    }
    catch (error) {
        if (error.code !== 'MODULE_NOT_FOUND')
            throw error;
        throw new Error('SQLite session storage (useSQliteFileStore) requires the optional integration connect-sqlite3. ' +
            'Install it in your application with npm install connect-sqlite3@^0.9.15.');
    }
    const SQLiteStore = require(modulePath)(session);
    return new SQLiteStore({ dir: cwd, db: 'sessions.db' });
}
function createApp(configOrPath) {
    let defaults = {
        pwd: process.cwd(),
        cwd: process.cwd(),
        views: 'views',
        viewEngine: undefined, //'pug',
        publicFolders: ['public'],
        useSessionFileStore: false,
        useSQliteFileStore: false,
        session: {
            name: 'cookalook',
            secret: 'ChangeMe'
        },
        port: 3000
    };
    let config = { ...defaults };
    if (typeof configOrPath == 'string') {
        config = { ...config, ...require(configOrPath) };
    }
    else if (typeof configOrPath == 'object') {
        config = { ...config, ...configOrPath };
    }
    config = { ...defaults, ...config };
    if (process.env.DEBUG) {
        console.log('FACILE CONFIG:', config);
    }
    var bodyParser = require('body-parser');
    var app = (0, express_1.default)();
    app.otto_config = config;
    if (config.serveFavicon) {
        let favicon = require('serve-favicon');
        // app.use(favicon);
        app.use(favicon(path.join(__dirname, '../public/favicon.ico')));
    }
    if (config.log) {
        let logger = require('morgan');
        app.use(logger('dev'));
    }
    /**
     * monkey patch to allow dots
     */
    var qs = require('qs');
    let _qsparse = qs.parse;
    qs.parse = function (str, opts) {
        return _qsparse(str, { allowDots: true, ...opts });
    };
    if (config.bodyParserJSONOptions) {
        app.use(bodyParser.json(config.bodyParserJSONOptions));
    }
    else {
        app.use(bodyParser.json());
    }
    if (config.bodyParserUrlEncodedOptions) {
        app.use(bodyParser.urlencoded({ extended: true, ...config.bodyParserUrlEncodedOptions }));
    }
    else {
        app.use(bodyParser.urlencoded({ extended: true }));
    }
    app.set('x-powered-by', false);
    // view engine setup
    app.set('views', path.join(config.cwd, config.views));
    if (config.viewEngine) {
        app.set('view engine', config.viewEngine);
    }
    for (let i = 0; i < (config?.publicFolders?.length || 0); i++) {
        app.use(express_1.default.static(path.join(config.cwd, config.publicFolders[i])));
    }
    if (config.useSessionFileStore || config.useSQliteFileStore || config.useThisSessionStore) {
        let sessionStore;
        let session = require('express-session');
        if (config.useThisSessionStore) {
            let store = config.useThisSessionStore(session);
            sessionStore = new store(config.sessionStoreOptions); //db:':memory:'
        }
        else {
            if (config.useSessionFileStore) {
                var FileStore = require('session-file-store')(session);
                sessionStore = new FileStore({
                    fallbackSessionFn: function (sessionId) {
                        return {
                            "cookie": {
                                "originalMaxAge": null,
                                "expires": null,
                                "httpOnly": true,
                                "path": "/"
                            }
                        };
                    }
                });
            }
            else if (config.useSQliteFileStore) {
                sessionStore = createSQLiteSessionStore(session, config.cwd);
            }
        }
        app.use(session({
            store: sessionStore,
            secret: config.session?.secret,
            resave: true,
            saveUninitialized: true,
            name: config.session?.name
        }));
    }
    app.start = function () {
        //catch 404 and forward to error handler
        app.use((req, res, next) => {
            var err = new Error('Not Found');
            err['status'] = 404;
            next(err);
        });
        // error handlers
        // development error handler
        // will print stacktrace
        if (app.get('env') === 'development') {
            app.use((err, req, res, next) => {
                res.status(err['status'] || 500);
                let vm = Object.assign({}, {
                    message: err.message,
                    error: err
                }, res.locals);
                console.error(err.status, err.message, req.method, req.url);
                /**
                 * if accept header is * then lets send back what they sent us
                 */
                if ((req.headers.accept?.indexOf('*') || 0) > -1) {
                    if (req.headers["content-type"] && req.headers["content-type"].indexOf('application/json') > -1) {
                        return res.json(vm);
                    }
                    else {
                        // let errViewP = path.join(config.cwd, config.views, 'error.pug');
                        // if (!existsSync(errViewP)) {
                        // 	errViewP = path.join(__dirname, '../../', 'views', 'error.pug');
                        // }
                        return res.send(`
						<html><body>${JSON.stringify(vm)}</body></html>
						`); //res.render(errViewP, vm);
                    }
                }
                else {
                    /**
                     * accept header is set. lets send them back what they want
                     */
                    return res.format({
                        html: function () {
                            // let errViewP = path.join(config.cwd, config.views, 'error.pug');
                            // if (!existsSync(errViewP)) {
                            // 	errViewP = path.join(__dirname, '../../', 'views', 'error.pug');
                            // }
                            return res.send(`
							<html><body>${JSON.stringify(vm)}</body></html>
							`);
                        },
                        json: function () {
                            return res.json(vm);
                        }
                    });
                }
            });
        }
        // production error handler
        // no stacktraces leaked to user
        app.use((err, req, res, next) => {
            res.status(err.status || 500);
            let vm = Object.assign({}, {
                message: err.message,
                error: {}
            }, res.locals);
            /**
                 * if accept header is * then lets send back what they sent us
                 */
            if (req.headers && req.headers.accept && req.headers.accept.indexOf('*') > -1) {
                if (req.headers["content-type"] && req.headers["content-type"].indexOf('application/json') > -1) {
                    return res.json(vm);
                }
                else {
                    return res.send(`
					<html><body>${JSON.stringify(vm)}</body></html>
					`);
                }
            }
            else {
                /**
                 * accept header is set. lets send them back what they want
                 */
                return res.format({
                    html: function () {
                        return res.send(`
						<html><body>${JSON.stringify(vm)}</body></html>
						`);
                    },
                    json: function () {
                        return res.json(vm);
                    }
                });
            }
        });
        // var debug = debugModule('facile_server');
        /**
         * Get port from environment and store in Express.
         */
        var port = normalizePort(process.env.PORT || config.port || '3000');
        app.set('port', port);
        /**
         * Create HTTP server.
         */
        var server = http.createServer(app);
        /**
         * Listen on provided port, on all network interfaces.
         */
        server.listen(port);
        server.on('error', onError);
        server.on('listening', onListening);
        /**
         * Normalize a port into a number, string, or false.
         */
        function normalizePort(val) {
            var port = parseInt(val, 10);
            if (isNaN(port)) {
                // named pipe
                return val;
            }
            if (port >= 0) {
                // port number
                return port;
            }
            return false;
        }
        /**
         * Event listener for HTTP server "error" event.
         */
        function onError(error) {
            if (error.syscall !== 'listen') {
                throw error;
            }
            var bind = typeof port === 'string'
                ? 'Pipe ' + port
                : 'Port ' + port;
            // handle specific listen errors with friendly messages
            switch (error.code) {
                case 'EACCES':
                    console.error(bind + ' requires elevated privileges');
                    process.exit(1);
                    break;
                case 'EADDRINUSE':
                    console.error(bind + ' is already in use');
                    process.exit(1);
                    break;
                default:
                    throw error;
            }
        }
        /**
         * Event listener for HTTP server "listening" event.
         */
        function onListening() {
            var addr = server.address();
            var bind = typeof addr === 'string'
                ? 'pipe ' + addr
                : 'port ' + addr?.port;
            console.info('Listening on ' + bind);
        }
        return server;
    };
    return app;
}
exports.oexpress = createApp;
// export default createApp;
//# sourceMappingURL=express.js.map