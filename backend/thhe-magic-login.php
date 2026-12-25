<?php
/**
 * THH Europe — eenmalige inloglink voor Beheer                         25 dec 2026
 *
 * Voegt twee publieke POST-routes toe aan thhe/v1:
 *   /magic-login/request   { email }  → altijd dezelfde bevestiging (geen e-mailenumeratie)
 *   /magic-login/verify    { token }  → normale Beheer-sessie { token, account }
 *
 * Alleen accounts met role=admin (zelfde poort als beheer.html na /login).
 * Token: 32 cryptografisch willekeurige bytes, alleen de SHA-256-hash in een transient,
 * 15 minuten geldig, bij de eerste verificatie direct verwijderd (eenmalig).
 * Mail-link: https://thheurope.com/beheer.html?magic_token=…
 *
 * Vereist de portaal-snippet (thhe_tbl, thhe_token_account, …) zodat de uitgegeven
 * sessie hetzelfde formaat heeft als /login en door bestaande /admin-routes wordt geaccepteerd.
 * Plakken in Code Snippets op thehealthhouse.nl, bereik "Alleen uitvoeren op de site / overal".
 * Bron: github.com/healthhouse-repo/thh-europe → backend/thhe-magic-login.php
 */
if ( ! defined( 'ABSPATH' ) ) { return; }

if ( ! defined( 'THHE_MAGIC_TTL' ) ) { define( 'THHE_MAGIC_TTL', 15 * MINUTE_IN_SECONDS ); }
if ( ! defined( 'THHE_MAGIC_FRONT' ) ) { define( 'THHE_MAGIC_FRONT', 'https://thheurope.com/beheer.html' ); }

function thhe_magic_ready() {
	return function_exists( 'thhe_tbl' ) && function_exists( 'thhe_token_account' );
}

function thhe_magic_res( $data, $status = 200 ) {
	$r = new WP_REST_Response( $data, (int) $status );
	$r->header( 'Cache-Control', 'no-store, private' );
	return $r;
}

function thhe_magic_err( $code, $message, $status ) {
	return thhe_magic_res( array( 'error' => $code, 'message' => $message ), $status );
}

function thhe_magic_body( $req ) {
	if ( function_exists( 'thhe_body' ) ) {
		$b = thhe_body( $req );
		if ( is_array( $b ) ) { return $b; }
	}
	$p = $req->get_json_params();
	return is_array( $p ) ? $p : array();
}

function thhe_magic_ip() {
	foreach ( array( 'HTTP_CF_CONNECTING_IP', 'REMOTE_ADDR' ) as $k ) {
		if ( empty( $_SERVER[ $k ] ) ) { continue; }
		$ip = trim( (string) $_SERVER[ $k ] );
		if ( filter_var( $ip, FILTER_VALIDATE_IP ) ) { return $ip; }
	}
	return '0.0.0.0';
}

function thhe_magic_rate( $bucket, $max, $ttl ) {
	$key = 'thhe_ml_rl_' . $bucket;
	$n   = (int) get_transient( $key );
	if ( $n >= $max ) { return false; }
	set_transient( $key, $n + 1, $ttl );
	return true;
}

function thhe_magic_hash( $raw ) {
	return hash( 'sha256', (string) $raw );
}

function thhe_magic_tkey( $hash ) {
	return 'thhe_ml_' . $hash;
}

/** Eerste verify claimt de hash atomair; daarna is de transient weg en werkt de link niet meer. */
function thhe_magic_consume( $hash ) {
	global $wpdb;
	$key  = thhe_magic_tkey( $hash );
	$data = get_transient( $key );
	if ( ! is_array( $data ) ) { return null; }
	$claim = 'thhe_ml_used_' . $hash;
	$ins   = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s,%s,'no')", $claim, (string) time() ) );
	delete_transient( $key );
	if ( 1 !== (int) $ins ) { return null; }
	return $data;
}

function thhe_magic_find_admin( $email ) {
	global $wpdb;
	$email = strtolower( sanitize_email( (string) $email ) );
	if ( ! is_email( $email ) || ! thhe_magic_ready() ) { return null; }
	$t   = thhe_tbl( 'accounts' );
	$acc = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $t WHERE email=%s LIMIT 1", $email ) );
	if ( ! $acc || 'admin' !== (string) $acc->role ) { return null; }
	if ( isset( $acc->status ) && in_array( (string) $acc->status, array( 'blocked', 'rejected' ), true ) ) { return null; }
	return $acc;
}

function thhe_magic_account_public( $acc ) {
	foreach ( array( 'thhe_acc_public', 'thhe_account_public', 'thhe_public_account', 'thhe_acc_out', 'thhe_account_out', 'thhe_acc_payload' ) as $fn ) {
		if ( ! function_exists( $fn ) ) { continue; }
		try {
			$ref = new ReflectionFunction( $fn );
			if ( $ref->getNumberOfParameters() < 1 ) { continue; }
			$out = $fn( $acc );
			if ( is_array( $out ) && ! empty( $out['email'] ) ) {
				$out['role'] = 'admin';
				return $out;
			}
		} catch ( Exception $e ) { // phpcs:ignore Generic.CodeAnalysis.EmptyStatement.DetectedCatch
		}
	}
	$row = is_object( $acc ) ? get_object_vars( $acc ) : (array) $acc;
	unset( $row['password'], $row['pass'], $row['pass_hash'], $row['password_hash'], $row['token'], $row['token_hash'] );
	$row['id']    = isset( $row['id'] ) ? (int) $row['id'] : 0;
	$row['role']  = 'admin';
	$row['email'] = isset( $row['email'] ) ? (string) $row['email'] : '';
	if ( empty( $row['no'] ) && ! empty( $row['account_no'] ) ) { $row['no'] = $row['account_no']; }
	if ( isset( $row['is_test'] ) && ! isset( $row['test'] ) ) { $row['test'] = (int) $row['is_test']; }
	if ( isset( $row['created_at'] ) && ! isset( $row['created'] ) ) { $row['created'] = $row['created_at']; }
	return $row;
}

function thhe_magic_token_works( $tok, $acc ) {
	if ( ! $tok || ! function_exists( 'thhe_token_account' ) ) { return false; }
	$req = new WP_REST_Request( 'POST', '/thhe/v1/me' );
	$req->set_header( 'X-THHE-Token', $tok );
	$got = thhe_token_account( $req );
	return $got && isset( $got->id, $got->role ) && (int) $got->id === (int) $acc->id && 'admin' === (string) $got->role;
}

function thhe_magic_call_issuer( $fn, $acc, $remember ) {
	if ( ! function_exists( $fn ) ) { return ''; }
	try {
		$ref = new ReflectionFunction( $fn );
		$n   = $ref->getNumberOfParameters();
		if ( $n >= 2 ) { $res = $fn( $acc, $remember ); }
		elseif ( 1 === $n ) { $res = $fn( $acc ); }
		else { return ''; }
	} catch ( Exception $e ) {
		return '';
	}
	if ( is_array( $res ) && ! empty( $res['token'] ) ) { return (string) $res['token']; }
	if ( is_string( $res ) && strlen( $res ) >= 16 ) { return $res; }
	return '';
}

function thhe_magic_portal_source() {
	global $wpdb;
	$table = $wpdb->prefix . 'snippets';
	$found = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) );
	if ( $found !== $table ) { return ''; }
	$rows = $wpdb->get_col( "SELECT code FROM $table WHERE active=1 AND code LIKE '%function thhe_token_account%'" );
	return $rows ? implode( "\n", $rows ) : '';
}

function thhe_magic_hash_token( $raw, $src ) {
	if ( $src && preg_match( '/hash_hmac\s*\(\s*[\'"]sha256[\'"]\s*,\s*\$[a-zA-Z0-9_]+/', $src ) ) {
		$salt = '';
		if ( preg_match( '/hash_hmac\s*\(\s*[\'"]sha256[\'"].{0,80}(wp_salt\s*\([^)]*\)|AUTH_KEY|SECURE_AUTH_KEY)/', $src, $m ) ) {
			if ( 0 === strpos( $m[1], 'wp_salt' ) ) { $salt = wp_salt( 'auth' ); }
			elseif ( defined( $m[1] ) ) { $salt = (string) constant( $m[1] ); }
		}
		if ( '' === $salt ) { $salt = wp_salt( 'auth' ); }
		return hash_hmac( 'sha256', $raw, $salt );
	}
	if ( function_exists( 'wp_hash' ) && $src && false !== strpos( $src, 'wp_hash(' ) && false !== strpos( $src, 'thhe_token_account' ) ) {
		return wp_hash( $raw );
	}
	return hash( 'sha256', $raw );
}

function thhe_magic_session_ttl( $remember, $src ) {
	if ( $remember ) { return 30 * DAY_IN_SECONDS; }
	if ( $src && preg_match( '/remember.{0,80}(DAY_IN_SECONDS|HOUR_IN_SECONDS|\d{3,})/', $src ) ) {
		// fallback below if we cannot parse the short session cleanly
	}
	if ( $src && preg_match( '/\$remember\s*\?\s*([^:]+):\s*([^;]+);/', $src, $m ) ) {
		$expr = trim( $m[2] );
		if ( preg_match( '/^(\d+)\s*\*\s*DAY_IN_SECONDS$/', $expr, $n ) ) { return (int) $n[1] * DAY_IN_SECONDS; }
		if ( preg_match( '/^(\d+)\s*\*\s*HOUR_IN_SECONDS$/', $expr, $n ) ) { return (int) $n[1] * HOUR_IN_SECONDS; }
		if ( 'DAY_IN_SECONDS' === $expr ) { return DAY_IN_SECONDS; }
		if ( 'HOUR_IN_SECONDS' === $expr ) { return HOUR_IN_SECONDS; }
	}
	return DAY_IN_SECONDS;
}

function thhe_magic_store_schema_token( $acc, $raw, $remember, $src ) {
	global $wpdb;
	$hash = thhe_magic_hash_token( $raw, $src );
	$ttl  = thhe_magic_session_ttl( $remember, $src );
	$exp  = time() + $ttl;
	$now  = gmdate( 'Y-m-d H:i:s' );
	$expd = gmdate( 'Y-m-d H:i:s', $exp );

	$tables = $wpdb->get_col( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'thhe_' ) . '%' ) );
	foreach ( (array) $tables as $table ) {
		if ( ! preg_match( '/token|session/', $table ) ) { continue; }
		$cols = $wpdb->get_col( "SHOW COLUMNS FROM `$table`", 0 );
		if ( ! $cols ) { continue; }
		$row = array();
		foreach ( array( 'account_id', 'acc_id', 'user_id', 'aid' ) as $c ) {
			if ( in_array( $c, $cols, true ) ) { $row[ $c ] = (int) $acc->id; break; }
		}
		foreach ( array( 'token_hash', 'hash', 'token', 'selector' ) as $c ) {
			if ( in_array( $c, $cols, true ) ) { $row[ $c ] = ( 'token' === $c && ! in_array( 'token_hash', $cols, true ) && ! in_array( 'hash', $cols, true ) ) ? $raw : $hash; break; }
		}
		if ( in_array( 'expires', $cols, true ) ) { $row['expires'] = $expd; }
		if ( in_array( 'expires_at', $cols, true ) ) { $row['expires_at'] = $expd; }
		if ( in_array( 'expiry', $cols, true ) ) { $row['expiry'] = $exp; }
		if ( in_array( 'created_at', $cols, true ) ) { $row['created_at'] = $now; }
		if ( in_array( 'created', $cols, true ) ) { $row['created'] = $now; }
		if ( in_array( 'remember', $cols, true ) ) { $row['remember'] = $remember ? 1 : 0; }
		if ( in_array( 'ip', $cols, true ) ) { $row['ip'] = thhe_magic_ip(); }
		if ( count( $row ) >= 2 && false !== $wpdb->insert( $table, $row ) ) { return true; }
	}

	$acc_table = thhe_tbl( 'accounts' );
	$cols      = $wpdb->get_col( "SHOW COLUMNS FROM `$acc_table`", 0 );
	$upd       = array();
	if ( in_array( 'token_hash', $cols, true ) ) { $upd['token_hash'] = $hash; }
	elseif ( in_array( 'token', $cols, true ) ) { $upd['token'] = $hash; }
	if ( in_array( 'token_expires', $cols, true ) ) { $upd['token_expires'] = $expd; }
	if ( in_array( 'token_expiry', $cols, true ) ) { $upd['token_expiry'] = $exp; }
	if ( $upd ) {
		$wpdb->update( $acc_table, $upd, array( 'id' => (int) $acc->id ) );
		return true;
	}

	if ( $src && preg_match( '/set_transient\s*\(\s*[\'"]([^\'"]*thhe[^\'"]*)[\'"]\s*\.\s*/', $src, $m ) ) {
		set_transient( $m[1] . $hash, (int) $acc->id, $ttl );
		return true;
	}
	set_transient( 'thhe_tok_' . $hash, (int) $acc->id, $ttl );
	set_transient( 'thhe_token_' . $hash, (int) $acc->id, $ttl );
	return true;
}

function thhe_magic_issue_session( $acc, $remember ) {
	$remember = $remember ? 1 : 0;
	$issuers  = array(
		'thhe_issue_token', 'thhe_make_token', 'thhe_new_token', 'thhe_token_issue',
		'thhe_create_token', 'thhe_token_create', 'thhe_session_create', 'thhe_login_token',
		'thhe_start_session', 'thhe_set_token', 'thhe_issue_session', 'thhe_make_session',
	);
	foreach ( $issuers as $fn ) {
		$tok = thhe_magic_call_issuer( $fn, $acc, $remember );
		if ( $tok && thhe_magic_token_works( $tok, $acc ) ) { return $tok; }
	}

	$src = thhe_magic_portal_source();
	$raw = bin2hex( random_bytes( 32 ) );
	thhe_magic_store_schema_token( $acc, $raw, $remember, $src );
	if ( thhe_magic_token_works( $raw, $acc ) ) { return $raw; }

	// Laatste poging: ruwe token i.p.v. hash, of omgekeerd, opnieuw toetsen na alternate transient-keys.
	$hash = thhe_magic_hash_token( $raw, $src );
	foreach ( array( 'thhe_tok_' . $raw, 'thhe_token_' . $raw, 'thhe_sess_' . $hash, 'thhe_sess_' . $raw ) as $k ) {
		set_transient( $k, (int) $acc->id, thhe_magic_session_ttl( $remember, $src ) );
		if ( thhe_magic_token_works( $raw, $acc ) ) { return $raw; }
	}
	return '';
}

function thhe_magic_touch_login( $acc ) {
	global $wpdb;
	if ( ! thhe_magic_ready() ) { return; }
	$t    = thhe_tbl( 'accounts' );
	$cols = $wpdb->get_col( "SHOW COLUMNS FROM `$t`", 0 );
	if ( in_array( 'last_login', $cols, true ) ) {
		$wpdb->update( $t, array( 'last_login' => gmdate( 'Y-m-d H:i:s' ) ), array( 'id' => (int) $acc->id ) );
	}
	if ( function_exists( 'thhe_log' ) ) {
		thhe_log( 'login', '', 'magic-login', (int) $acc->id, (string) $acc->email );
	}
}

function thhe_magic_mail( $acc, $raw ) {
	$link    = THHE_MAGIC_FRONT . '?magic_token=' . rawurlencode( $raw );
	$subject = 'Eenmalige inloglink voor THH Europe Beheer';
	$body    = "Hallo,\n\n"
		. "Via deze link log je één keer in op THH Europe Beheer. De link is 15 minuten geldig en werkt maar één keer.\n\n"
		. $link . "\n\n"
		. "Heb je deze link niet aangevraagd? Dan kun je deze e-mail negeren. Er verandert niets aan je account.\n\n"
		. "THH Europe\n";
	$headers = array( 'Content-Type: text/plain; charset=UTF-8' );
	if ( function_exists( 'thhe_s' ) ) {
		$from = (string) thhe_s( 'mail_from' );
		$name = (string) thhe_s( 'mail_name' );
		if ( $from && is_email( $from ) ) {
			$headers[] = 'From: ' . ( $name ? $name . ' ' : '' ) . '<' . $from . '>';
		}
		$reply = (string) thhe_s( 'reply_to' );
		if ( $reply && is_email( $reply ) ) { $headers[] = 'Reply-To: ' . $reply; }
	}
	return wp_mail( $acc->email, $subject, $body, $headers );
}

function thhe_magic_request( $req ) {
	$generic = array(
		'ok'      => 1,
		'message' => 'Als dit adres bij een beheeraccount hoort, is er een eenmalige inloglink gemaild. Die is 15 minuten geldig en werkt één keer.',
	);
	if ( ! thhe_magic_ready() ) {
		return thhe_magic_err( 'unavailable', 'Inloggen via een link is tijdelijk niet beschikbaar.', 503 );
	}
	$ip = thhe_magic_ip();
	if ( ! thhe_magic_rate( 'req_ip_' . md5( $ip ), 15, THHE_MAGIC_TTL ) ) {
		return thhe_magic_err( 'rate', 'Te veel pogingen. Probeer het over 15 minuten opnieuw.', 429 );
	}

	$b     = thhe_magic_body( $req );
	$email = isset( $b['email'] ) ? strtolower( trim( (string) $b['email'] ) ) : '';
	// Altijd hashen, ook bij een ongeldig adres, zodat de responstijd weinig verklapt.
	thhe_magic_hash( $email . '|' . $ip );

	if ( ! is_email( $email ) ) { return thhe_magic_res( $generic ); }
	if ( ! thhe_magic_rate( 'req_em_' . thhe_magic_hash( $email ), 5, THHE_MAGIC_TTL ) ) {
		return thhe_magic_res( $generic );
	}

	$acc = thhe_magic_find_admin( $email );
	if ( ! $acc ) { return thhe_magic_res( $generic ); }

	$raw  = bin2hex( random_bytes( 32 ) );
	$hash = thhe_magic_hash( $raw );
	$prev = get_transient( 'thhe_ml_acc_' . (int) $acc->id );
	if ( is_string( $prev ) && $prev ) { delete_transient( thhe_magic_tkey( $prev ) ); }
	set_transient( thhe_magic_tkey( $hash ), array(
		'account_id' => (int) $acc->id,
		'email'      => (string) $acc->email,
		'exp'        => time() + THHE_MAGIC_TTL,
	), THHE_MAGIC_TTL );
	set_transient( 'thhe_ml_acc_' . (int) $acc->id, $hash, THHE_MAGIC_TTL );
	thhe_magic_mail( $acc, $raw );
	return thhe_magic_res( $generic );
}

function thhe_magic_verify( $req ) {
	if ( ! thhe_magic_ready() ) {
		return thhe_magic_err( 'unavailable', 'Inloggen via een link is tijdelijk niet beschikbaar.', 503 );
	}
	$ip = thhe_magic_ip();
	if ( ! thhe_magic_rate( 'ver_ip_' . md5( $ip ), 20, THHE_MAGIC_TTL ) ) {
		return thhe_magic_err( 'rate', 'Te veel pogingen. Probeer het over 15 minuten opnieuw.', 429 );
	}

	$b   = thhe_magic_body( $req );
	$raw = isset( $b['token'] ) ? preg_replace( '/[^a-f0-9]/', '', strtolower( (string) $b['token'] ) ) : '';
	if ( 64 !== strlen( $raw ) ) {
		return thhe_magic_err( 'invalid_link', 'Deze inloglink is ongeldig, verlopen of al gebruikt.', 401 );
	}

	$hash = thhe_magic_hash( $raw );
	$data = thhe_magic_consume( $hash );
	if ( ! $data || empty( $data['account_id'] ) || empty( $data['exp'] ) || (int) $data['exp'] < time() ) {
		return thhe_magic_err( 'invalid_link', 'Deze inloglink is ongeldig, verlopen of al gebruikt.', 401 );
	}

	global $wpdb;
	$acc = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . thhe_tbl( 'accounts' ) . ' WHERE id=%d LIMIT 1', (int) $data['account_id'] ) );
	if ( ! $acc || 'admin' !== (string) $acc->role ) {
		return thhe_magic_err( 'invalid_link', 'Deze inloglink is ongeldig, verlopen of al gebruikt.', 401 );
	}
	if ( isset( $acc->status ) && in_array( (string) $acc->status, array( 'blocked', 'rejected' ), true ) ) {
		return thhe_magic_err( 'invalid_link', 'Deze inloglink is ongeldig, verlopen of al gebruikt.', 401 );
	}

	$remember = ! empty( $b['remember'] ) ? 1 : 0;
	$sess     = thhe_magic_issue_session( $acc, $remember );
	if ( ! $sess ) {
		return thhe_magic_err( 'session', 'De sessie kon niet worden gestart. Log in met e-mail en wachtwoord.', 500 );
	}
	thhe_magic_touch_login( $acc );
	delete_transient( 'thhe_ml_acc_' . (int) $acc->id );
	return thhe_magic_res( array(
		'ok'      => 1,
		'token'   => $sess,
		'account' => thhe_magic_account_public( $acc ),
	) );
}

add_action( 'rest_api_init', function () {
	register_rest_route( 'thhe/v1', '/magic-login/request', array(
		'methods'             => 'POST',
		'callback'            => 'thhe_magic_request',
		'permission_callback' => '__return_true',
	) );
	register_rest_route( 'thhe/v1', '/magic-login/verify', array(
		'methods'             => 'POST',
		'callback'            => 'thhe_magic_verify',
		'permission_callback' => '__return_true',
	) );
}, 20 );

add_action( 'thhe_magic_cleanup', function () {
	global $wpdb;
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND option_value < %s", $wpdb->esc_like( 'thhe_ml_used_' ) . '%', (string) ( time() - DAY_IN_SECONDS ) ) );
} );
add_action( 'init', function () {
	if ( ! wp_next_scheduled( 'thhe_magic_cleanup' ) ) { wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', 'thhe_magic_cleanup' ); }
} );
