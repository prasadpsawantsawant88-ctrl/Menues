# Menues alerts in n8n

`menues-alerts.json` is an n8n workflow that receives every alert from the Menues app, sends a short message to the right Telegram chat and adds a row to a Google Sheet.

```
Alert from Menues → Drop repeats → Write the message → For staff? ─┬─ Telegram: staff group ─┬→ Log to Google Sheet
                                                                   └─ Telegram: manager ─────┘
```

| Alert | Goes to |
|---|---|
| Table free, dish running late, long queue, guest did not arrive | Staff group |
| Payment failed, or an alert the workflow does not know | Manager |

The file holds no keys, chat ids or sheet id. Fill those in inside n8n and never commit an export that contains them.

## Set up

1. **Telegram:** create a bot with @BotFather, add it to the staff group, and have the manager send it one message.
2. **n8n credentials:**
   - *Header Auth* named `Menues alert key`: name `X-Menues-Key`, value = a random key of at least 24 characters.
   - *Telegram API* named `Menues Alerts Bot`: the bot's token.
   - *Google Sheets OAuth2* named `Menues Google Sheets`.
3. **Google Sheet:** a sheet called *Menues Alert Log* with a tab named `Alerts` and this first row: `Received`, `Happened`, `Delay (s)`, `Event`, `Message`, `Sent to`, `Telegram`, `Attempt`, `Alert id`.
4. **Import** `menues-alerts.json`, choose the credentials on the nodes, and replace `PASTE_STAFF_GROUP_CHAT_ID`, `PASTE_MANAGER_CHAT_ID` and `PASTE_SHEET_ID`. Publish the workflow.
5. **Menues app settings:** `ALERT_WEBHOOK_URL` = the Webhook node's *production* URL (it ends in `/webhook/menues-alerts`), `ALERT_WEBHOOK_KEY` = the same key as in step 2. Restart the app.

## Check it

- `npm run test:n8n` runs the workflow file against the real Menues server with an imitation n8n, Telegram and Google Sheet. It checks the logic, not n8n itself.
- Then trigger each of the five alerts in the live app ([how](../../docs/integrations/alerts-and-kpis.md#triggering-each-alert-live-class-demo)), and confirm the message, the row and the delay. Also check that a wrong key is refused (403), and that an alert sent while n8n is asleep arrives after a retry.

## Good to know

- A repeat is recognised by the alert's `id`, so a retry never sends the same message twice.
- If Telegram does not accept a message after three tries, the row is still written, with `FAILED` in the *Telegram* column.
- *Delay (s)* runs from the event in the app to n8n receiving it.
- Messages carry table, queue and order numbers only, never names or phone numbers.
