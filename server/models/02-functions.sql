/*
  This file contains all the stored functions used in bhima's database and queries.
  It should be loaded after schema.sql.
*/

DELIMITER $$

/*
  HUID(hexUuid)

  Converts a hex uuid (36 chars) into a binary uuid (16 bytes)
*/
CREATE FUNCTION HUID(_uuid CHAR(36))
RETURNS BINARY(16) DETERMINISTIC SQL SECURITY INVOKER
  RETURN UUID_TO_BIN(_uuid);
$$

/*
  BUID(binaryUuid)

  Converts a binary uuid (16 bytes) to dash-delimited hex UUID (36 characters).
*/
CREATE FUNCTION BUID(b BINARY(16))
RETURNS CHAR(36) DETERMINISTIC SQL SECURITY INVOKER
BEGIN
  RETURN BIN_TO_UUID(b);
END
$$

/*
  GetExchangeRate(p_enterprise_id, p_currency_id, date)

  Returns the current exchange rate (`rate` column) for the given currency from
  the database.  It is up to the callee to determine how to treat the rate.

  @TODO Is there some way to make this do the IF() select as well?

  EXAMPLE

  SET currentExchangeRate = GetExchangeRate(p_enterprise_id, p_currency_id, date);
  SET currentExchangeRate = (SELECT IF(recordCurrencyId = enterpriseCurrencyId, 1, currentExchangeRate));
*/
CREATE FUNCTION GetExchangeRate(
  p_enterprise_id SMALLINT,
  p_currency_id INT,
  p_date TIMESTAMP
)
RETURNS DECIMAL(19, 8)
READS SQL DATA
SQL SECURITY INVOKER
BEGIN
  RETURN (
    SELECT e.rate FROM exchange_rate AS e
    WHERE e.enterprise_id = p_enterprise_id
      AND e.currency_id = p_currency_id
      AND e.date < DATE(p_date) + INTERVAL 1 DAY
    ORDER BY e.date DESC
    LIMIT 1
  );
END $$

/*
Sometime we need to get the exchange rate by the project id
*/
CREATE FUNCTION GetExchangeRateByProject(
  p_project_id SMALLINT,
  p_currency_id INT,
  date TIMESTAMP
)
RETURNS DECIMAL(19, 8)
READS SQL DATA
SQL SECURITY INVOKER
BEGIN
  RETURN (SELECT GetExchangeRate(p.enterprise_id, p_currency_id, date) FROM project p WHERE p.id = p_project_id);
END $$


/*
  GenerateTransactionId(p_project_id)

  Returns a new transaction id to be stored in the database by scanning for used
  ids in the posting_journal and general_ledger tables.

  Optimisation note: on the second iteration of this function a SUBSELECT to fetch
  the project string is used in favour of a table JOIN. This is because the previous function made a call
  to `MAX` which aggregates results and actually returns the project string even
  if there are no records in either journal table. Without this aggregate call
  nothing is returned and a NULL id will be returned if there are no records.

  EXAMPLE

  SET transId = SELECT GenerateTransactionid(projectid);
*/
CREATE FUNCTION GenerateTransactionId(
  p_target_project_id SMALLINT
)
RETURNS VARCHAR(100)
NOT DETERMINISTIC
READS SQL DATA
SQL SECURITY INVOKER
BEGIN
  RETURN (
    SELECT CONCAT(
      (SELECT abbr AS project_string FROM project WHERE id = p_target_project_id),
      IFNULL(MAX(current_max) + 1, 1)
    ) AS id
    FROM (
      (
        SELECT trans_id_reference_number AS current_max
        FROM general_ledger
        WHERE project_id = p_target_project_id
        ORDER BY trans_id_reference_number DESC
        LIMIT 1
      )
      UNION ALL
      (
        SELECT trans_id_reference_number AS current_max FROM posting_journal
        WHERE project_id = p_target_project_id
        ORDER BY trans_id_reference_number DESC
        LIMIT 1
      )
    )A
  );
END $$


/**
 GetTransactionNumberPart(transId, p_project_id)

 Returns the number part of a transaction ID.
*/
CREATE FUNCTION GetTransactionNumberPart(
  trans_id TEXT,
  project_id SMALLINT
)
RETURNS INT
NOT DETERMINISTIC
READS SQL DATA
SQL SECURITY INVOKER
BEGIN
  RETURN (
    SELECT SUBSTRING(trans_id, CHAR_LENGTH(project.abbr) + 1)
    FROM project
    WHERE id = project_id
  );
END $$


/*
  PredictAccountTypeId(p_account_number)

  Returns the account type id of the given account number
*/
CREATE FUNCTION PredictAccountTypeId(p_account_number INT)
RETURNS MEDIUMINT
NOT DETERMINISTIC
READS SQL DATA
SQL SECURITY INVOKER
BEGIN
  DECLARE v_one_digit CHAR(1);
  DECLARE v_two_digit CHAR(2);
  DECLARE v_account_type VARCHAR(20);
  DECLARE v_account_type_id MEDIUMINT;

  SET v_one_digit = LEFT(p_account_number, 1);
  SET v_two_digit = LEFT(p_account_number, 2);

  -- Logic Tree
  IF (v_one_digit = '1') THEN SET v_account_type = 'equity';
  ELSEIF (v_one_digit IN ('2', '3', '4', '5')) THEN SET v_account_type = 'asset';
  ELSEIF (v_one_digit = '6') THEN SET v_account_type = 'expense';
  ELSEIF (v_one_digit = '7') THEN SET v_account_type = 'income';
  END IF;

  -- Override based on specific two-digit codes
  IF (v_two_digit = '40') THEN SET v_account_type = 'liability';
  ELSEIF (v_two_digit IN ('80', '82', '84', '86', '88')) THEN SET v_account_type = 'income';
  ELSEIF (v_two_digit IN ('81', '83', '85', '87', '89')) THEN SET v_account_type = 'expense';
  END IF;

  SET v_account_type_id = (SELECT id FROM account_type WHERE `type` = v_account_type LIMIT 1);

  RETURN v_account_type_id;
END
$$

DELIMITER ;
