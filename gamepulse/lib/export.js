/**
 * Converts array of JSON objects to CSV string and triggers browser download.
 * @param {Array} data - Array of objects
 * @param {string} filename - Filename for download
 */
export function exportToCSV(data, filename = 'gamepulse_export.csv') {
  if (!data || !Array.isArray(data) || data.length === 0) {
    alert('No data available to export');
    return;
  }

  // Get keys from first object
  const keys = Object.keys(data[0]).filter(k => typeof data[0][k] !== 'object');
  const header = keys.join(',');

  const rows = data.map(obj => {
    return keys.map(k => {
      let val = obj[k] ?? '';
      if (typeof val === 'string') {
        val = `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    }).join(',');
  });

  const csvContent = 'data:text/csv;charset=utf-8,' + [header, ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
