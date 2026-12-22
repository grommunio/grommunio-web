<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

require_once 'test/smimeTest.php';
require_once 'php/class.certificate.php';
require_once 'php/util.php';

/**
 * @internal
 *
 * @coversNothing
 */
class CertificateTest extends SMIMETest {
	protected $countryName;
	protected $stateOrProvinceName;
	protected $localityName;
	protected $organizationName;
	protected $organizationalUnitName;
	protected $commonName;
	protected $emailAddress;
	protected $validFrom;
	protected $validTo;
	protected $certdata;
	protected $cert;

	protected function setUp(): void {
		$this->countryName = "NL";
		$this->stateOrProvinceName = "Zuid Holland";
		$this->localityName = "Delft";
		$this->organizationName = "grommunio";
		$this->organizationalUnitName = "Dev";
		$this->commonName = "John";
		$this->emailAddress = "dev@grommunio.com";
		$dn = [
			"countryName" => $this->countryName,
			"stateOrProvinceName" => $this->stateOrProvinceName,
			"localityName" => $this->localityName,
			"organizationName" => $this->organizationName,
			"organizationalUnitName" => $this->organizationalUnitName,
			"commonName" => $this->commonName,
			"emailAddress" => $this->emailAddress,
		];
		$config = ['config' => OPENSSL_CONF_PATH];
		$daysvalid = 365;
		$privkey = openssl_pkey_new();
		$csr = openssl_csr_new($dn, $privkey, $config);
		$this->validFrom = time();
		$this->validTo = time() + (86400 * 365);
		$sscert = openssl_csr_sign($csr, null, $privkey, $daysvalid, $config);
		openssl_x509_export($sscert, $publickey);

		$this->certdata = $publickey;
		$this->cert = new Certificate($this->certdata);
	}

	public function testEmailaddress() {
		$this->assertEquals($this->cert->emailAddress(), $this->emailAddress);
	}

	public function testOcspExceptionStatus() {
		$revoked = new OCSPException('revoked', OCSP_CERT_STATUS, null, 'revoked');
		$this->assertSame(OCSP_CERT_STATUS_REVOKED, $revoked->getCertStatus());
		$this->assertNull((new OCSPException('no issuer', OCSP_NO_ISSUER))->getCertStatus());
	}

	public function testDerPem() {
		$pem = $this->cert->pem();
		$der = $this->cert->der();

		// FIXME: remove der2pem
		$this->assertEquals($pem, der2pem($der));
		$this->assertEquals($this->certdata, $pem);
	}

	public function testValidFrom() {
		$this->assertEqualsWithDelta($this->validFrom, $this->cert->validFrom(), 2);
	}

	public function testValidTo() {
		$this->assertEqualsWithDelta($this->validTo, $this->cert->validTo(), 2);
	}

	public function testExpired() {
		$expired = new Certificate(file_get_contents(__DIR__ . '/user.crt'));
		$this->assertFalse($expired->valid());
	}

	public function testCAURL() {
		$this->assertEmpty($this->cert->caURL());
	}

	public function testOCSPURL() {
		$this->assertEmpty($this->cert->ocspURL());
	}

	public function testIssuer() {
		$this->assertNull($this->cert->issuer());
	}

	public function testFingerprint() {
		$this->assertNotEmpty($this->cert->fingerprint());
		$this->assertNotEmpty($this->cert->fingerprint('md5'));
	}

	public function testGetName() {
		$name = $this->cert->getName();
		$this->assertStringContainsString($this->emailAddress, $name);
		$this->assertStringContainsString($this->countryName, $name);
		$this->assertStringContainsString($this->stateOrProvinceName, $name);
	}
}
