function filterUpcomingGroupDepartures(rows, now = new Date()) {
  const today = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now).split('/').reverse().join(''));

  return rows.filter(row => {
    const label = String(row.start_date_label || '').trim();
    const iso = label.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const written = label.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]+)[\s,-]+(\d{4})\b/i);
    const year = Number(iso?.[1] || written?.[3]);
    const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const month = iso ? Number(iso[2]) : monthNames.indexOf(written?.[2].slice(0, 3).toLowerCase()) + 1;
    const day = Number(iso?.[3] || written?.[1]);
    const date = new Date(Date.UTC(year, month - 1, day));
    // A missing year or invalid date is ambiguous, so keep the departure visible.
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return true;
    return year * 10000 + month * 100 + day >= today;
  });
}

async function loadGroupTripCardDates(trips, fetchRows) {
  const dates = new Map();
  if (!trips.length) return dates;
  const ids = trips.map(trip => '"' + String(trip.id).replace(/["\\]/g, '\\$&') + '"').join(',');
  const rows = await fetchRows('group_trip_dates',
    'select=group_trip_id,start_date_label,date_day,date_month&group_trip_id=in.' + encodeURIComponent('(' + ids + ')'));
  filterUpcomingGroupDepartures(rows).sort((a, b) => {
    return Date.parse(a.start_date_label) - Date.parse(b.start_date_label);
  }).forEach(row => {
    const label = row.date_day && row.date_month
      ? row.date_day + ' ' + row.date_month.slice(0, 3)
      : row.start_date_label;
    if (!label) return;
    if (!dates.has(row.group_trip_id)) dates.set(row.group_trip_id, []);
    const tripDates = dates.get(row.group_trip_id);
    if (!tripDates.includes(label)) tripDates.push(label);
  });
  return dates;
}
