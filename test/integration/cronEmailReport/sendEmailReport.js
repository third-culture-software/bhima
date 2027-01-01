const net = require('node:net');

/**
 * Starts a minimal SMTP server that keeps the messages it receives.
 * @returns {Promise<object>} the server, its port and the list of received messages
 */
async function startSMTPServer() {
  const messages = [];

  const server = net.createServer(socket => {
    let message = null;
    let buffer = '';
    const reply = (text) => socket.write(`${text}\r\n`);

    reply('220 localhost');
    socket.on('error', () => {});

    socket.on('data', chunk => {
      buffer += chunk;
      const lines = buffer.split('\r\n');
      buffer = lines.pop();

      lines.forEach(line => {
        if (message) {
          if (line !== '.') { message.push(line); return; }
          messages.push(message.join('\r\n'));
          message = null;
          reply('250 OK');
          return;
        }

        const command = line.split(' ')[0].toUpperCase();
        if (command === 'EHLO') { reply('250-localhost\r\n250 AUTH PLAIN'); }
        else if (command === 'AUTH') { reply('235 OK'); }
        else if (command === 'DATA') { message = []; reply('354 Go ahead'); }
        else if (command === 'QUIT') { reply('221 Bye'); socket.end(); }
        else { reply('250 OK'); }
      });
    });
  });

  await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
  return { server, messages, port : server.address().port };
}

describe('test/integration/cronEmailReport/sendEmailReport Sending an automatic report', () => {
  const OHADA_BALANCE_SHEET = 'ohada_balance_sheet_report';
  const ENTITY_GROUP_UUID = '00099B1D184A48DEB93D45FBD0AB3898';

  let smtp;
  let smtpId;
  let cronId;

  before(async () => {
    smtp = await startSMTPServer();

    let res = await agent.post('/smtp').send({
      smtp_host : '127.0.0.1',
      smtp_port : smtp.port,
      smtp_secure : 0,
      smtp_username : 'bhima',
      smtp_password : 'password',
      from_address : 'bhima@example.com',
    });
    expect(res).to.have.status(201);
    smtpId = res.body.id;

    res = await agent.get(`/reports/keys/${OHADA_BALANCE_SHEET}`);
    expect(res).to.have.status(200);
    const [report] = res.body;

    res = await agent.post('/cron_email_reports').send({
      cron : {
        report_id : report.id,
        label : 'Balance sheet',
        entity_group_uuid : ENTITY_GROUP_UUID,
        cron_id : 1,
        has_dynamic_dates : 0,
      },
      reportOptions : { fiscal_id : 4, lang : 'fr', renderer : 'html' },
    });
    expect(res).to.have.status(201);
    cronId = res.body.id;
  });

  after(async () => {
    await agent.delete(`/cron_email_reports/${cronId}`);
    await agent.delete(`/smtp/${smtpId}`);
    smtp.server.close();
  });

  it('POST /cron_email_reports/:id sends an email with the report attached', async () => {
    const res = await agent.post(`/cron_email_reports/${cronId}`);
    expect(res).to.have.status(201);

    expect(smtp.messages).to.have.length(1);
    const [message] = smtp.messages;
    expect(message).to.include('Subject: Balance sheet');

    // the attachment is the last part of the message
    const attachment = message.split('Content-Disposition: attachment').pop();
    const [, content] = attachment.split('\r\n\r\n');
    const html = Buffer.from(content, 'base64').toString();
    expect(html).to.include('Fiscal Year 2018');

    // the name of the file is readable
    expect(message).not.to.include('%20');
  });
});
