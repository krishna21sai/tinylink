// code for shorten url form backend

import axios from 'axios';
export const shortenUrl = async (target_url) => {
    try {
        const response = await axios.post('http://localhost:5000/shorten', { target_url });
        return response.data;
    } catch (error) {
        console.error('Error shortening URL:', error);
        throw error;
    }
};
