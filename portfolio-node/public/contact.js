document.addEventListener('DOMContentLoaded', () => {
  // Event listener for the form submission
  const form = document.getElementById('contact-form');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault(); // Prevent form from submitting the traditional way

    // Gather form data
    const formData = {
      name: document.getElementById('name').value.trim(),
      email: document.getElementById('email').value.trim(),
      message: document.getElementById('message').value.trim(),
    };

    // Send the form data to the server using fetch()
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });


    // Get the server's response
    const data = await response.json();
    // Display the server's response in the browser
    document.getElementById('status').textContent = data.confirmation;

    // Log the server's response to the console
    console.log(data);
  });
});
