import express from "express";
import * as path from "path";
import * as http from "http";
import { OptionsJson, OptionsUrlencoded } from 'body-parser'
export type facile_express_app = express.Express & { start(): void, otto_config: facile_express_config }
interface facile_express_config {
	views?: string;
	viewEngine?: string;
	publicFolders?: string[];
	useSessionFileStore?: boolean;
	useThisSessionStore?: Function;
	sessionStoreOptions?: Object;
	useSQliteFileStore?: boolean;
	pwd?: string;
	cwd?: string;
	session?: {
		name?: string,
		secret?: string
	},
	serveFavicon?: boolean,
	log?: boolean,
	port?: number,
	bodyParserJSONOptions?: OptionsJson,
	bodyParserUrlEncodedOptions?: OptionsUrlencoded
}
/**
 * Resolve the optional integration only when SQLite is selected.
 * Keep initialization/native binding errors intact rather than misreporting them
 * as a missing optional package.
 */
function createSQLiteSessionStore(session: any, cwd?: string) {
	let modulePath: string;
	try {
		modulePath = require.resolve('connect-sqlite3');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND') throw error;
		throw new Error(
			'SQLite session storage (useSQliteFileStore) requires the optional integration connect-sqlite3. ' +
			'Install it in your application with npm install connect-sqlite3@^0.9.15.'
		);
	}
	const SQLiteStore = require(modulePath)(session);
	return new SQLiteStore({ dir: cwd, db: 'sessions.db' });
}

function createApp(pathToConfig?: string): facile_express_app;
function createApp(config?: facile_express_config): facile_express_app;
function createApp(configOrPath?: facile_express_config | string): facile_express_app {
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
	}
	let config: facile_express_config = { ...defaults };
	if (typeof configOrPath == 'string') {
		config = { ...config, ...require(configOrPath) }
	} else if (typeof configOrPath == 'object') {
		config = { ...config, ...configOrPath }
	}
	config = { ...defaults, ...config }
	if (process.env.DEBUG) {
		console.log('FACILE CONFIG:', config);
	}


	var bodyParser = require('body-parser');



	var app = express();
	(<any>app).otto_config = config;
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
	}
	if (config.bodyParserJSONOptions) {
		app.use(bodyParser.json(config.bodyParserJSONOptions));
	} else {
		app.use(bodyParser.json());
	}
	if (config.bodyParserUrlEncodedOptions) {
		app.use(bodyParser.urlencoded({ extended: true, ...config.bodyParserUrlEncodedOptions }));
	} else {
		app.use(bodyParser.urlencoded({ extended: true }));
	}

	app.set('x-powered-by', false);
	// view engine setup
	app.set('views', path.join(config.cwd!, config.views!));
	if (config.viewEngine) {
		app.set('view engine', config.viewEngine);
	}
	for (let i = 0; i < (config?.publicFolders?.length || 0); i++) {
		app.use(express.static(path.join(config.cwd!, config.publicFolders![i])));
	}

	if (config.useSessionFileStore || config.useSQliteFileStore || config.useThisSessionStore) {
		let sessionStore;
		let session = require('express-session');
		if (config.useThisSessionStore) {
			let store = config.useThisSessionStore(session);
			sessionStore = new store(config.sessionStoreOptions); //db:':memory:'
		} else {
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

			} else if (config.useSQliteFileStore) {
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



	(<any>app).start = function () {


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

			app.use((err: any, req: express.Request, res: express.Response, next) => {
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
					} else {
						// let errViewP = path.join(config.cwd, config.views, 'error.pug');
						// if (!existsSync(errViewP)) {
						// 	errViewP = path.join(__dirname, '../../', 'views', 'error.pug');
						// }
						return res.send(`
						<html><body>${JSON.stringify(vm)}</body></html>
						`)//res.render(errViewP, vm);
					}
				} else {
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
							`)
						},
						json: function () {
							return res.json(vm);
						}
					})
				}
			});
		}
		// production error handler
		// no stacktraces leaked to user
		app.use((err: any, req, res, next) => {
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
				} else {
					return res.send(`
					<html><body>${JSON.stringify(vm)}</body></html>
					`)
				}
			} else {
				/**
				 * accept header is set. lets send them back what they want
				 */
				return res.format({
					html: function () {
						return res.send(`
						<html><body>${JSON.stringify(vm)}</body></html>
						`)
					},
					json: function () {
						return res.json(vm);
					}
				})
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
				: 'Port ' + port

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
	}
	return <facile_express_app>app;
}






export const oexpress = createApp;
// export default createApp;
