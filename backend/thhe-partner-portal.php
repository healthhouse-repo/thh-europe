<?php
/**
 * THH Europe — partnerportaal-API (uitbreiding op het bestaande B2B-portaal)
 *
 * Plakken in Code Snippets op thehealthhouse.nl, naast de bestaande thhe/v1-snippets.
 * GitHub Pages kan geen geheimen of Moneybird/WooCommerce-calls doen; deze routes horen
 * daarom op de bestaande WordPress-backend.
 *
 * Geplande live bronnen (nooit in de frontend zetten):
 *   MONEYBIRD_API_TOKEN_EUROPE  facturen en betalingen
 *   WC_CONSUMER_KEY             producten, voorraad, orders
 *   WC_CONSUMER_SECRET
 *   MOLLIE_API_KEY of STRIPE_SECRET_KEY  betaallinks
 *
 * Zolang deze snippet niet live staat, gebruikt thheurope.com de sample-adapters
 * in assets/js/portal-data.js.
 *
 * Routes (POST, header X-THHE-Token):
 *   /portal/dashboard
 *   /portal/orders
 *   /portal/invoices
 *   /portal/invoices/pay
 *   /portal/claims
 *   /portal/lists
 *   /portal/documents
 *   /portal/admin/partners
 */
if ( ! defined( 'ABSPATH' ) ) { return; }

function thhe_portal_env( $key ) {
	$v = getenv( $key );
	return is_string( $v ) ? $v : '';
}

function thhe_portal_account( $req ) {
	$tok = '';
	if ( is_object( $req ) && method_exists( $req, 'get_header' ) ) {
		$tok = (string) $req->get_header( 'x-thhe-token' );
	}
	if ( ! $tok || ! function_exists( 'thhe_token_account' ) ) { return null; }
	return thhe_token_account( $tok );
}

function thhe_portal_need( $req ) {
	$acc = thhe_portal_account( $req );
	if ( ! $acc ) {
		return new WP_REST_Response( array( 'error' => 'auth', 'message' => 'Niet ingelogd' ), 401 );
	}
	return $acc;
}

/**
 * Betaallink-adapter. Live: Mollie of Stripe, sleutel alleen uit de omgeving.
 * Sample: geen externe call.
 */
function thhe_portal_payment_link( $invoice_no, $amount ) {
	$mollie = thhe_portal_env( 'MOLLIE_API_KEY' );
	$stripe = thhe_portal_env( 'STRIPE_SECRET_KEY' );
	if ( $mollie || $stripe ) {
		return array(
			'provider' => $mollie ? 'mollie' : 'stripe',
			'status'   => 'adapter_ready',
			'invoice'  => $invoice_no,
			'amount'   => $amount,
			'checkout' => '',
			'message'  => 'Live betaalprovider is geconfigureerd; koppel hier de bestaande checkout.',
		);
	}
	return array(
		'provider' => 'sample',
		'status'   => 'sample',
		'invoice'  => $invoice_no,
		'amount'   => $amount,
		'checkout' => 'https://thheurope.com/#account',
		'message'  => 'Voorbeeld-betaallink. Zet MOLLIE_API_KEY of STRIPE_SECRET_KEY op de server voor live betalen.',
	);
}

add_action( 'rest_api_init', function () {
	$routes = array( 'dashboard', 'orders', 'invoices', 'claims', 'lists', 'documents', 'admin/partners' );
	foreach ( $routes as $route ) {
		register_rest_route( 'thhe/v1', '/portal/' . $route, array(
			'methods'  => 'POST',
			'permission_callback' => '__return_true',
			'callback' => function ( $req ) use ( $route ) {
				$acc = thhe_portal_need( $req );
				if ( $acc instanceof WP_REST_Response ) { return $acc; }
				return new WP_REST_Response( array(
					'ok' => true,
					'route' => $route,
					'source' => 'wordpress',
					'moneybird_configured' => (bool) thhe_portal_env( 'MONEYBIRD_API_TOKEN_EUROPE' ),
					'woo_configured' => (bool) ( thhe_portal_env( 'WC_CONSUMER_KEY' ) && thhe_portal_env( 'WC_CONSUMER_SECRET' ) ),
					'account' => is_array( $acc ) ? array( 'company' => $acc['company'] ?? '' ) : null,
					'note' => 'Koppel hier Moneybird-facturen en WooCommerce-orders. Tot die tijd gebruikt de site sampledata.',
				), 200 );
			},
		) );
	}
	register_rest_route( 'thhe/v1', '/portal/invoices/pay', array(
		'methods'  => 'POST',
		'permission_callback' => '__return_true',
		'callback' => function ( $req ) {
			$acc = thhe_portal_need( $req );
			if ( $acc instanceof WP_REST_Response ) { return $acc; }
			$body = $req->get_json_params();
			$no = is_array( $body ) ? (string) ( $body['invoice'] ?? '' ) : '';
			$amount = is_array( $body ) ? (float) ( $body['amount'] ?? 0 ) : 0;
			return new WP_REST_Response( thhe_portal_payment_link( $no, $amount ), 200 );
		},
	) );
} );
